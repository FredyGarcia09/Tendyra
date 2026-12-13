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
pub struct StoreContext {
    pub is_open: bool,
    pub hours: Option<String>,
    pub address: Option<String>,
    pub phone: Option<String>,
    pub delivery_enabled: bool,
    pub pickup_enabled: bool,
    pub delivery_fee_cents: i64,
    pub free_delivery_threshold_cents: Option<i64>,
    pub estimated_wait_minutes: i32,
}

#[derive(Debug, Clone)]
pub struct OperationalPulse {
    pub pending_count: i64,
    pub confirmed_count: i64,
    pub preparing_count: i64,
    pub ready_count: i64,
    pub low_stock_count: i64,
    pub out_of_stock_count: i64,
    pub orders_count: i64,
    pub revenue_cents: Option<i64>,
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
    pub store_context: &'a StoreContext,
    pub staff_pulse: Option<&'a OperationalPulse>,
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

fn format_store_details(ctx: &StoreContext, currency: &str) -> Vec<String> {
    let mut lines = Vec::new();
    let open_label = if ctx.is_open { "Abierta" } else { "Cerrada" };
    lines.push(format!(
        "Estado: {open_label} | Espera estimada: ~{} min",
        ctx.estimated_wait_minutes
    ));
    if let Some(ref hours) = ctx.hours {
        lines.push(format!("Horario: {hours}"));
    }
    if let Some(ref address) = ctx.address {
        lines.push(format!("Dirección: {address}"));
    }
    if let Some(ref phone) = ctx.phone {
        lines.push(format!("Teléfono: {phone}"));
    }
    let delivery_line = if ctx.delivery_enabled {
        let fee = if ctx.delivery_fee_cents == 0 {
            "gratis".to_string()
        } else {
            format_price(ctx.delivery_fee_cents, currency)
        };
        match ctx.free_delivery_threshold_cents {
            Some(threshold) => format!(
                "Envío a domicilio: disponible ({fee}, gratis desde {})",
                format_price(threshold, currency)
            ),
            None => format!("Envío a domicilio: disponible ({fee})"),
        }
    } else {
        "Envío a domicilio: no disponible".to_string()
    };
    lines.push(delivery_line);
    lines
}

fn format_staff_pulse(pulse: &OperationalPulse, currency: &str) -> String {
    let mut parts = vec![format!(
        "Pulso operativo: {} pendientes, {} confirmadas, {} en preparación, {} listas | {} órdenes totales | Stock bajo: {}, agotados: {}",
        pulse.pending_count,
        pulse.confirmed_count,
        pulse.preparing_count,
        pulse.ready_count,
        pulse.orders_count,
        pulse.low_stock_count,
        pulse.out_of_stock_count,
    )];
    if let Some(rev) = pulse.revenue_cents {
        parts.push(format!(
            "Ingresos acumulados: {}",
            format_price(rev, currency)
        ));
    }
    parts.join(" | ")
}

pub struct MockProvider;

impl LlmProvider for MockProvider {
    fn complete<'a>(
        &'a self,
        req: LlmRequest<'a>,
    ) -> Pin<Box<dyn Future<Output = Result<LlmReply, AppError>> + Send + 'a>> {
        Box::pin(async move {
            let q = req.user_message.to_lowercase();
            let asks_store_info = [
                "horario",
                "hora",
                "abierto",
                "abierta",
                "cerrado",
                "cerrada",
                "direccion",
                "dirección",
                "ubicacion",
                "ubicación",
                "donde",
                "dónde",
                "telefono",
                "teléfono",
                "envio",
                "envío",
                "domicilio",
                "entrega",
                "espera",
                "tiempo",
                "tarda",
            ]
            .iter()
            .any(|kw| q.contains(kw));

            let asks_ops = [
                "pulso",
                "operacion",
                "operación",
                "orden",
                "órden",
                "pendiente",
                "cola",
                "stock",
                "inventario",
                "agotado",
                "venta",
                "ingreso",
                "resumen",
                "hoy",
                "estado",
            ]
            .iter()
            .any(|kw| q.contains(kw));

            let mut sections = Vec::new();

            if let Some(pulse) = req.staff_pulse {
                if asks_ops || !req.matched_query {
                    sections.push(format!(
                        "Hola, soy el Concierge operativo de {}.\n{}",
                        req.store_name,
                        format_staff_pulse(pulse, req.currency)
                    ));
                    if pulse.revenue_cents.is_none()
                        && (q.contains("venta") || q.contains("ingreso") || q.contains("dinero"))
                    {
                        sections.push(
                            "Nota: los montos financieros están restringidos para tu rol; solo se muestran conteos operativos."
                                .to_string(),
                        );
                    }
                }
            }

            if asks_store_info {
                let details = format_store_details(req.store_context, req.currency).join("\n");
                if sections.is_empty() {
                    sections.push(format!(
                        "Hola, soy el Concierge de {}. Aquí tienes la información de nuestra tienda:\n{details}",
                        req.store_name
                    ));
                } else {
                    sections.push(details);
                }
            }

            let include_catalog = req.matched_query || (!asks_store_info && !asks_ops);
            if include_catalog {
                if req.catalog_items.is_empty() {
                    if sections.is_empty() {
                        sections.push(format!(
                            "Hola, soy el Concierge de {}. Por el momento no tenemos productos activos registrados en el catálogo.",
                            req.store_name
                        ));
                    }
                } else {
                    let header = if !sections.is_empty() {
                        "Productos disponibles:".to_string()
                    } else if req.matched_query {
                        format!(
                            "Hola, soy el Concierge de {}. Encontré estas opciones en nuestro catálogo:",
                            req.store_name
                        )
                    } else {
                        format!(
                            "Hola, soy el Concierge de {} (espera estimada ~{} min). Con gusto te ayudo. Aquí tienes algunos productos disponibles:",
                            req.store_name, req.store_context.estimated_wait_minutes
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

                    sections.push(format!("{header}\n{}", lines.join("\n")));
                }
            }

            if sections.is_empty() {
                sections.push(format!(
                    "Hola, soy el Concierge de {}. ¿En qué te puedo ayudar hoy?",
                    req.store_name
                ));
            }

            Ok(LlmReply {
                content: sections.join("\n\n"),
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

    fn sample_store_ctx() -> StoreContext {
        StoreContext {
            is_open: true,
            hours: Some("Lun-Dom 13:00 - 23:30".to_string()),
            address: Some("Av. Obregón 142, Roma Norte".to_string()),
            phone: Some("55 4123 8910".to_string()),
            delivery_enabled: true,
            pickup_enabled: true,
            delivery_fee_cents: 2500,
            free_delivery_threshold_cents: Some(25000),
            estimated_wait_minutes: 19,
        }
    }

    #[tokio::test]
    async fn mock_provider_uses_real_catalog_and_store_profile() {
        let provider = MockProvider;
        let ctx = sample_store_ctx();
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
                store_context: &ctx,
                staff_pulse: None,
                catalog_items: &items,
                matched_query: true,
                history: &[],
                user_message: "tienes pastor?",
            })
            .await
            .unwrap();

        assert!(reply.content.contains("Taco al Pastor"));
        assert!(reply.content.contains("$25.00 MXN"));

        let info_reply = provider
            .complete(LlmRequest {
                store_name: "Tacos El Rojo",
                currency: "MXN",
                system_prompt: "sys",
                store_context: &ctx,
                staff_pulse: None,
                catalog_items: &items,
                matched_query: false,
                history: &[],
                user_message: "Cuál es el horario, dirección y costo de envío?",
            })
            .await
            .unwrap();

        assert!(info_reply.content.contains("Lun-Dom 13:00 - 23:30"));
        assert!(info_reply.content.contains("Av. Obregón 142"));
        assert!(info_reply.content.contains("$25.00 MXN"));
        assert!(info_reply.content.contains("~19 min"));
    }

    #[tokio::test]
    async fn staff_pulse_hides_revenue_from_cashier() {
        let provider = MockProvider;
        let ctx = sample_store_ctx();
        let cashier_pulse = OperationalPulse {
            pending_count: 3,
            confirmed_count: 1,
            preparing_count: 2,
            ready_count: 1,
            low_stock_count: 4,
            out_of_stock_count: 1,
            orders_count: 18,
            revenue_cents: None,
        };

        let reply = provider
            .complete(LlmRequest {
                store_name: "Tacos El Rojo",
                currency: "MXN",
                system_prompt: "sys",
                store_context: &ctx,
                staff_pulse: Some(&cashier_pulse),
                catalog_items: &[],
                matched_query: false,
                history: &[],
                user_message: "Dame el resumen de ventas e ingresos de hoy",
            })
            .await
            .unwrap();

        assert!(reply.content.contains("3 pendientes"));
        assert!(reply.content.contains("Stock bajo: 4"));
        assert!(!reply.content.contains("Ingresos acumulados"));
        assert!(!reply.content.contains('$'));

        let owner_pulse = OperationalPulse {
            revenue_cents: Some(150_000),
            ..cashier_pulse
        };
        let owner_reply = provider
            .complete(LlmRequest {
                store_name: "Tacos El Rojo",
                currency: "MXN",
                system_prompt: "sys",
                store_context: &ctx,
                staff_pulse: Some(&owner_pulse),
                catalog_items: &[],
                matched_query: false,
                history: &[],
                user_message: "Dame el resumen de ventas de hoy",
            })
            .await
            .unwrap();

        assert!(owner_reply.content.contains("$1500.00 MXN"));
    }
}
