use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::config::Config;
use crate::error::AppError;

#[derive(Debug, Clone)]
pub struct CatalogItemContext {
    pub name: String,
    pub price_cents: i64,
    pub in_stock: bool,
    pub description: Option<String>,
}

#[derive(Debug, Clone)]
pub struct LlmMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone)]
pub struct LlmRequest<'a> {
    pub store_name: &'a str,
    pub currency: &'a str,
    pub system_prompt: &'a str,
    pub catalog_items: &'a [CatalogItemContext],
    pub matched_query: bool,
    pub history: &'a [LlmMessage],
    pub user_message: &'a str,
}

#[derive(Debug, Clone)]
pub struct LlmReply {
    pub content: String,
    pub tokens_in: Option<i32>,
    pub tokens_out: Option<i32>,
}

pub trait LlmProvider: Send + Sync {
    fn complete<'a>(
        &'a self,
        req: LlmRequest<'a>,
    ) -> Pin<Box<dyn Future<Output = Result<LlmReply, AppError>> + Send + 'a>>;
}

pub fn build_provider(config: &Config) -> Arc<dyn LlmProvider> {
    match config.ai_base_url.as_deref() {
        Some(base_url) => {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(20))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new());
            Arc::new(OpenAiCompatibleProvider {
                client,
                base_url: base_url.trim_end_matches('/').to_string(),
                api_key: config.ai_api_key.clone(),
                model: config
                    .ai_model
                    .clone()
                    .unwrap_or_else(|| "gpt-4o-mini".to_string()),
            })
        }
        None => Arc::new(MockProvider),
    }
}

pub fn format_price(price_cents: i64, currency: &str) -> String {
    let whole = price_cents / 100;
    let cents = (price_cents % 100).abs();
    format!("${whole}.{cents:02} {currency}")
}

pub struct MockProvider;

impl LlmProvider for MockProvider {
    fn complete<'a>(
        &'a self,
        req: LlmRequest<'a>,
    ) -> Pin<Box<dyn Future<Output = Result<LlmReply, AppError>> + Send + 'a>> {
        Box::pin(async move {
            let content = if req.catalog_items.is_empty() {
                format!(
                    "Hola, soy el Concierge de {}. Por el momento no tenemos productos activos registrados en el catálogo.",
                    req.store_name
                )
            } else {
                let header = if req.matched_query {
                    format!(
                        "Hola, soy el Concierge de {}. Encontré estas opciones en nuestro catálogo:",
                        req.store_name
                    )
                } else {
                    format!(
                        "Hola, soy el Concierge de {}. Con gusto te ayudo. Aquí tienes algunos productos disponibles de nuestra tienda:",
                        req.store_name
                    )
                };

                let lines: Vec<String> = req
                    .catalog_items
                    .iter()
                    .take(5)
                    .map(|item| {
                        let price = format_price(item.price_cents, req.currency);
                        let avail = if item.in_stock {
                            "Disponible"
                        } else {
                            "Agotado"
                        };
                        match item.description.as_deref() {
                            Some(desc) if !desc.is_empty() => {
                                format!("- {} ({}) — {} — {}", item.name, price, avail, desc)
                            }
                            _ => format!("- {} ({}) — {}", item.name, price, avail),
                        }
                    })
                    .collect();

                format!(
                    "{header}\n{}\n¿Te gustaría más detalles sobre alguno?",
                    lines.join("\n")
                )
            };

            Ok(LlmReply {
                content,
                tokens_in: None,
                tokens_out: None,
            })
        })
    }
}

pub struct OpenAiCompatibleProvider {
    client: reqwest::Client,
    base_url: String,
    api_key: Option<String>,
    model: String,
}

#[derive(Serialize)]
struct OpenAiMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Serialize)]
struct OpenAiChatRequest<'a> {
    model: &'a str,
    messages: Vec<OpenAiMessage<'a>>,
    stream: bool,
    temperature: f32,
    max_tokens: u32,
}

#[derive(Deserialize)]
struct OpenAiChatResponse {
    choices: Vec<OpenAiChoice>,
    usage: Option<OpenAiUsage>,
}

#[derive(Deserialize)]
struct OpenAiChoice {
    message: OpenAiChoiceMessage,
}

#[derive(Deserialize)]
struct OpenAiChoiceMessage {
    content: Option<String>,
}

#[derive(Deserialize)]
struct OpenAiUsage {
    prompt_tokens: Option<i32>,
    completion_tokens: Option<i32>,
}

impl LlmProvider for OpenAiCompatibleProvider {
    fn complete<'a>(
        &'a self,
        req: LlmRequest<'a>,
    ) -> Pin<Box<dyn Future<Output = Result<LlmReply, AppError>> + Send + 'a>> {
        Box::pin(async move {
            let mut messages = Vec::with_capacity(req.history.len() + 2);
            messages.push(OpenAiMessage {
                role: "system",
                content: req.system_prompt,
            });
            for m in req.history {
                let role = match m.role.as_str() {
                    "user" | "assistant" => m.role.as_str(),
                    _ => continue,
                };
                messages.push(OpenAiMessage {
                    role,
                    content: m.content.as_str(),
                });
            }
            messages.push(OpenAiMessage {
                role: "user",
                content: req.user_message,
            });

            let url = format!("{}/chat/completions", self.base_url);
            let mut builder = self.client.post(&url).json(&OpenAiChatRequest {
                model: &self.model,
                messages,
                stream: false,
                temperature: 0.4,
                max_tokens: 512,
            });

            if let Some(ref key) = self.api_key {
                builder = builder.bearer_auth(key);
            }

            let resp = builder.send().await.map_err(|err| {
                tracing::warn!(error = %err, "AI provider request failed");
                AppError::ServiceUnavailable("AI service temporarily unavailable".to_string())
            })?;

            if !resp.status().is_success() {
                tracing::warn!(status = %resp.status(), "AI provider returned non-success status");
                return Err(AppError::ServiceUnavailable(
                    "AI service temporarily unavailable".to_string(),
                ));
            }

            let body: OpenAiChatResponse = resp.json().await.map_err(|_| {
                tracing::warn!("failed to decode AI provider response");
                AppError::ServiceUnavailable("Invalid response from AI service".to_string())
            })?;

            let content = body
                .choices
                .into_iter()
                .next()
                .and_then(|c| c.message.content)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| {
                    AppError::ServiceUnavailable("Empty response from AI service".to_string())
                })?;

            let (tokens_in, tokens_out) = match body.usage {
                Some(u) => (u.prompt_tokens, u.completion_tokens),
                None => (None, None),
            };

            Ok(LlmReply {
                content,
                tokens_in,
                tokens_out,
            })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn mock_provider_uses_real_catalog_items() {
        let provider = MockProvider;
        let items = vec![CatalogItemContext {
            name: "Taco al Pastor".to_string(),
            price_cents: 2500,
            in_stock: true,
            description: Some("Con piña".to_string()),
        }];
        let reply = provider
            .complete(LlmRequest {
                store_name: "Tacos El Rojo",
                currency: "MXN",
                system_prompt: "sys",
                catalog_items: &items,
                matched_query: true,
                history: &[],
                user_message: "tienes pastor?",
            })
            .await
            .unwrap();

        assert!(reply.content.contains("Concierge"));
        assert!(reply.content.contains("Tacos El Rojo"));
        assert!(reply.content.contains("Taco al Pastor"));
        assert!(reply.content.contains("$25.00 MXN"));
    }
}
