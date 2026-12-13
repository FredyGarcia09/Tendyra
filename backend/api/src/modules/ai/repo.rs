use sea_orm::{
    ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use uuid::Uuid;

use crate::entities::{ai_conversation, ai_message, product, tenant};
use crate::error::AppError;
use crate::modules::products::repo as products_repo;

pub async fn find_tenant_by_id<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
) -> Result<Option<tenant::Model>, AppError> {
    Ok(tenant::Entity::find_by_id(tenant_id).one(conn).await?)
}

pub async fn find_conversation<C: ConnectionTrait>(
    conn: &C,
    conversation_id: Uuid,
    tenant_id: Uuid,
    channel: &str,
) -> Result<Option<ai_conversation::Model>, AppError> {
    Ok(ai_conversation::Entity::find()
        .filter(ai_conversation::Column::Id.eq(conversation_id))
        .filter(ai_conversation::Column::TenantId.eq(tenant_id))
        .filter(ai_conversation::Column::Channel.eq(channel))
        .one(conn)
        .await?)
}

pub async fn insert_conversation<C: ConnectionTrait>(
    conn: &C,
    id: Uuid,
    tenant_id: Uuid,
    channel: String,
) -> Result<ai_conversation::Model, AppError> {
    let model = ai_conversation::ActiveModel {
        id: Set(id),
        tenant_id: Set(tenant_id),
        channel: Set(channel),
        customer_id: Set(None),
        external_ref: Set(None),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn list_recent_messages<C: ConnectionTrait>(
    conn: &C,
    conversation_id: Uuid,
    tenant_id: Uuid,
    limit: u64,
) -> Result<Vec<ai_message::Model>, AppError> {
    let mut rows = ai_message::Entity::find()
        .filter(ai_message::Column::ConversationId.eq(conversation_id))
        .filter(ai_message::Column::TenantId.eq(tenant_id))
        .order_by_desc(ai_message::Column::CreatedAt)
        .order_by_desc(ai_message::Column::Id)
        .limit(limit)
        .all(conn)
        .await?;
    rows.reverse();
    Ok(rows)
}

pub struct NewAiMessage {
    pub id: Uuid,
    pub conversation_id: Uuid,
    pub tenant_id: Uuid,
    pub role: String,
    pub content: String,
    pub tokens_in: Option<i32>,
    pub tokens_out: Option<i32>,
}

pub async fn insert_message<C: ConnectionTrait>(
    conn: &C,
    input: NewAiMessage,
) -> Result<ai_message::Model, AppError> {
    let model = ai_message::ActiveModel {
        id: Set(input.id),
        conversation_id: Set(input.conversation_id),
        tenant_id: Set(input.tenant_id),
        role: Set(input.role),
        content: Set(input.content),
        tokens_in: Set(input.tokens_in),
        tokens_out: Set(input.tokens_out),
        ..Default::default()
    };
    Ok(model.insert(conn).await?)
}

pub async fn search_catalog_for_prompt<C: ConnectionTrait>(
    conn: &C,
    tenant_id: Uuid,
    query_text: &str,
) -> Result<(Vec<product::Model>, bool), AppError> {
    let matched = products_repo::list_products(
        conn,
        products_repo::ProductFilter {
            tenant_id,
            cursor_id: None,
            q: Some(query_text.to_string()),
            category_id: None,
            active: Some(true),
            stock_state: None,
            limit: 8,
        },
    )
    .await?;

    if !matched.is_empty() {
        return Ok((matched, true));
    }

    let fallback = products_repo::list_products(
        conn,
        products_repo::ProductFilter {
            tenant_id,
            cursor_id: None,
            q: None,
            category_id: None,
            active: Some(true),
            stock_state: None,
            limit: 8,
        },
    )
    .await?;

    Ok((fallback, false))
}
