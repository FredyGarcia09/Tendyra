use std::collections::HashMap;

use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set};
use serde_json::{json, Value};
use uuid::Uuid;

use crate::config::Config;
use crate::db::with_actor_txn;
use crate::entities::{product, tenant, user};
use crate::error::AppError;
use crate::modules::auth::repo as auth_repo;
use crate::modules::categories::repo as cat_repo;
use crate::modules::products::repo as prod_repo;
use crate::modules::tenants::dto::StoreProfileSettings;
use crate::security::jwt::Role;
use crate::security::password::hash_password;

fn demo_store_profile() -> StoreProfileSettings {
    StoreProfileSettings {
        short_name: Some("El Rojo".to_string()),
        tagline: Some("Tacos al pastor, suadero y aguas frescas al momento".to_string()),
        description: Some(
            "Taquería tradicional en la Roma con trompo al carbón, tortillas hechas a mano y salsas de la casa."
                .to_string(),
        ),
        address: Some("Av. Álvaro Obregón 142, Roma Norte, CDMX".to_string()),
        phone: Some("55 4123 8910".to_string()),
        hours: Some("Lun–Dom 13:00 – 23:30".to_string()),
        monogram: Some("ER".to_string()),
        highlights: Some(vec![
            "Trompo al carbón".to_string(),
            "Envío local".to_string(),
            "Salsas caseras".to_string(),
        ]),
        menu_lead: Some("Elige tus tacos, gringas o bebidas recién hechos.".to_string()),
        prep_base_minutes: Some(15),
        prep_minutes_per_order: Some(4),
        delivery_enabled: Some(true),
        pickup_enabled: Some(true),
        delivery_fee_cents: Some(2500),
        free_delivery_threshold_cents: Some(25000),
    }
}

struct SeedCategory {
    slug: &'static str,
    name: &'static str,
    position: i32,
}

struct SeedProduct {
    sku: &'static str,
    category_slug: &'static str,
    name: &'static str,
    description: &'static str,
    price_cents: i64,
    cost_cents: i64,
    stock_qty: i32,
    low_stock_threshold: i32,
    attributes: Value,
}

const CATEGORIES: &[SeedCategory] = &[
    SeedCategory {
        slug: "tacos",
        name: "Tacos",
        position: 1,
    },
    SeedCategory {
        slug: "quesadillas-y-gringas",
        name: "Quesadillas y Gringas",
        position: 2,
    },
    SeedCategory {
        slug: "bebidas",
        name: "Bebidas",
        position: 3,
    },
    SeedCategory {
        slug: "postres",
        name: "Postres",
        position: 4,
    },
    SeedCategory {
        slug: "extras-y-salsas",
        name: "Extras y Salsas",
        position: 5,
    },
];

type SeedRow = (
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    i64,
    i64,
    i32,
    Value,
);

fn seed_products() -> Vec<SeedProduct> {
    let items: Vec<SeedRow> = vec![
        // Tacos (12)
        (
            "SKU-001",
            "tacos",
            "Taco al Pastor",
            "Cerdo adobado al trompo con piña, cilantro y cebolla",
            2500,
            950,
            120,
            json!({"tortilla": "maiz", "picante": "bajo"}),
        ),
        (
            "SKU-002",
            "tacos",
            "Taco de Bistec",
            "Bistec de res a la plancha con cebolla asada",
            3200,
            1400,
            85,
            json!({"tortilla": "maiz", "proteina": "res"}),
        ),
        (
            "SKU-003",
            "tacos",
            "Taco de Suadero",
            "Suadero suave confitado al estilo CDMX",
            2800,
            1150,
            90,
            json!({"tortilla": "maiz", "proteina": "res"}),
        ),
        (
            "SKU-004",
            "tacos",
            "Taco de Chorizo",
            "Chorizo artesanal dorado a la plancha",
            2600,
            1000,
            75,
            json!({"tortilla": "maiz", "picante": "medio"}),
        ),
        (
            "SKU-005",
            "tacos",
            "Taco Campechano",
            "Mezcla de bistec y chorizo con nopales",
            3400,
            1450,
            60,
            json!({"tortilla": "maiz"}),
        ),
        (
            "SKU-006",
            "tacos",
            "Taco de Arrachera",
            "Arrachera marinada al carbón con guacamole",
            4500,
            2100,
            45,
            json!({"tortilla": "maiz", "corte": "premium"}),
        ),
        (
            "SKU-007",
            "tacos",
            "Taco de Carnitas",
            "Maciza y cuerito estilo Michoacán",
            3000,
            1200,
            70,
            json!({"tortilla": "maiz", "proteina": "cerdo"}),
        ),
        (
            "SKU-008",
            "tacos",
            "Taco de Barbacoa",
            "Barbacoa de borrego cocida lentamente",
            3800,
            1700,
            40,
            json!({"tortilla": "maiz"}),
        ),
        (
            "SKU-009",
            "tacos",
            "Taco de Lengua",
            "Lengua de res cocida al vapor muy suave",
            4200,
            1950,
            30,
            json!({"tortilla": "maiz"}),
        ),
        (
            "SKU-010",
            "tacos",
            "Taco de Tripa",
            "Tripa dorada crujiente al gusto",
            3500,
            1500,
            35,
            json!({"tortilla": "maiz", "textura": "crujiente"}),
        ),
        (
            "SKU-011",
            "tacos",
            "Taco de Pollo Asado",
            "Pechuga marinada con achiote y limón",
            2700,
            1050,
            65,
            json!({"tortilla": "maiz", "proteina": "pollo"}),
        ),
        (
            "SKU-012",
            "tacos",
            "Taco Vegetariano",
            "Hongos, nopales asados y queso panela",
            2600,
            950,
            4,
            json!({"tortilla": "maiz", "vegetariano": true}),
        ),
        // Quesadillas y Gringas (8)
        (
            "SKU-013",
            "quesadillas-y-gringas",
            "Gringa al Pastor",
            "Dos tortillas de harina con queso Oaxaca y pastor",
            6500,
            2600,
            55,
            json!({"tortilla": "harina", "queso": "oaxaca"}),
        ),
        (
            "SKU-014",
            "quesadillas-y-gringas",
            "Quesadilla de Bistec",
            "Tortilla grande de maíz o harina con bistec y queso",
            6800,
            2800,
            50,
            json!({"queso": "oaxaca"}),
        ),
        (
            "SKU-015",
            "quesadillas-y-gringas",
            "Quesadilla Sencilla",
            "Tortilla recién hecha rellena de queso Oaxaca",
            4200,
            1500,
            80,
            json!({"vegetariano": true}),
        ),
        (
            "SKU-016",
            "quesadillas-y-gringas",
            "Quesadilla de Flor de Calabaza",
            "Con epazote y queso fundido",
            4800,
            1800,
            25,
            json!({"vegetariano": true, "temporada": true}),
        ),
        (
            "SKU-017",
            "quesadillas-y-gringas",
            "Quesadilla de Huitlacoche",
            "Huitlacoche guisado con cebolla y chile",
            5200,
            2000,
            20,
            json!({"vegetariano": true}),
        ),
        (
            "SKU-018",
            "quesadillas-y-gringas",
            "Volcán al Pastor",
            "Tostada de maíz con queso gratinado y pastor",
            4500,
            1750,
            60,
            json!({"base": "tostada"}),
        ),
        (
            "SKU-019",
            "quesadillas-y-gringas",
            "Alambre de Res",
            "Bistec, pimiento, cebolla, tocino y queso fundido",
            13500,
            5800,
            30,
            json!({"porcion": "para compartir"}),
        ),
        (
            "SKU-020",
            "quesadillas-y-gringas",
            "Alambre Mixto",
            "Pastor, bistec, chorizo, pimientos y queso",
            14500,
            6200,
            28,
            json!({"porcion": "para compartir"}),
        ),
        // Bebidas (10)
        (
            "SKU-021",
            "bebidas",
            "Agua de Horchata 500ml",
            "Horchata tradicional con canela y arroz",
            3000,
            700,
            90,
            json!({"tamano": "500ml", "fria": true}),
        ),
        (
            "SKU-022",
            "bebidas",
            "Agua de Jamaica 500ml",
            "Infusión natural de flor de jamaica",
            3000,
            650,
            85,
            json!({"tamano": "500ml", "fria": true}),
        ),
        (
            "SKU-023",
            "bebidas",
            "Agua de Tamarindo 500ml",
            "Agua fresca natural de tamarindo",
            3000,
            700,
            60,
            json!({"tamano": "500ml"}),
        ),
        (
            "SKU-024",
            "bebidas",
            "Refresco Vidrio 355ml",
            "Refresco de cola en botella de vidrio",
            3200,
            1400,
            110,
            json!({"tamano": "355ml"}),
        ),
        (
            "SKU-025",
            "bebidas",
            "Refresco Sin Azúcar 355ml",
            "Lata fría sin azúcar",
            3200,
            1400,
            48,
            json!({"tamano": "355ml"}),
        ),
        (
            "SKU-026",
            "bebidas",
            "Boing Mango 350ml",
            "Néctar de mango bien frío",
            2800,
            1100,
            40,
            json!({"tamano": "350ml"}),
        ),
        (
            "SKU-027",
            "bebidas",
            "Boing Guayaba 350ml",
            "Néctar de guayaba bien frío",
            2800,
            1100,
            36,
            json!({"tamano": "350ml"}),
        ),
        (
            "SKU-028",
            "bebidas",
            "Agua Mineral 355ml",
            "Agua mineral con gas y limón opcional",
            2800,
            1000,
            72,
            json!({"tamano": "355ml"}),
        ),
        (
            "SKU-029",
            "bebidas",
            "Agua Natural 600ml",
            "Botella de agua purificada",
            2200,
            600,
            95,
            json!({"tamano": "600ml"}),
        ),
        (
            "SKU-030",
            "bebidas",
            "Café de Olla",
            "Café tradicional con piloncillo y canela",
            3500,
            800,
            3,
            json!({"caliente": true}),
        ),
        // Postres (4)
        (
            "SKU-031",
            "postres",
            "Flan Napolitano",
            "Rebanada de flan casero con caramelo",
            4500,
            1500,
            24,
            json!({"porcion": "individual"}),
        ),
        (
            "SKU-032",
            "postres",
            "Arroz con Leche",
            "Porción cremosa con pasas y canela",
            3800,
            1200,
            20,
            json!({"porcion": "individual"}),
        ),
        (
            "SKU-033",
            "postres",
            "Churros (3 pzas)",
            "Churros espolvoreados con azúcar y canela",
            4200,
            1300,
            30,
            json!({"piezas": 3}),
        ),
        (
            "SKU-034",
            "postres",
            "Pay de Limón",
            "Porción fría de pay de limón artesanal",
            4800,
            1700,
            4,
            json!({"porcion": "individual"}),
        ),
        // Extras y Salsas (6)
        (
            "SKU-035",
            "extras-y-salsas",
            "Guacamole Chico",
            "Aguacate machacado con jitomate y cilantro + totopos",
            4500,
            1800,
            50,
            json!({"tamano": "chico"}),
        ),
        (
            "SKU-036",
            "extras-y-salsas",
            "Cebollitas Cambray",
            "Orden de cebollitas asadas con limón",
            2500,
            700,
            65,
            json!({"vegetariano": true}),
        ),
        (
            "SKU-037",
            "extras-y-salsas",
            "Nopales Asados",
            "Porción de nopales tiernos a la plancha",
            2500,
            700,
            55,
            json!({"vegetariano": true}),
        ),
        (
            "SKU-038",
            "extras-y-salsas",
            "Frijoles Charros",
            "Tazón de frijoles con tocino y chorizo",
            3800,
            1300,
            40,
            json!({"caliente": true}),
        ),
        (
            "SKU-039",
            "extras-y-salsas",
            "Salsa Habanero 120ml",
            "Frasco para llevar de salsa tatemada de habanero",
            3500,
            1000,
            25,
            json!({"picante": "alto"}),
        ),
        (
            "SKU-040",
            "extras-y-salsas",
            "Salsa Roja Taquera 120ml",
            "Frasco para llevar de salsa roja clásica",
            3000,
            900,
            30,
            json!({"picante": "medio"}),
        ),
    ];

    items
        .into_iter()
        .map(
            |(
                sku,
                category_slug,
                name,
                description,
                price_cents,
                cost_cents,
                stock_qty,
                attributes,
            )| {
                SeedProduct {
                    sku,
                    category_slug,
                    name,
                    description,
                    price_cents,
                    cost_cents,
                    stock_qty,
                    low_stock_threshold: 5,
                    attributes,
                }
            },
        )
        .collect()
}

pub async fn run_seed(db: &DatabaseConnection, config: &Config) -> Result<(), AppError> {
    let owner_password = config.seed_owner_password.as_deref().ok_or_else(|| {
        AppError::BadRequest("SEED_OWNER_PASSWORD is required for seeding".to_string())
    })?;

    let password_hash = hash_password(owner_password)?;

    let existing_tenant = tenant::Entity::find()
        .filter(tenant::Column::Slug.eq("demo"))
        .one(db)
        .await?;

    let demo_profile = demo_store_profile();
    let demo_settings_json = serde_json::to_value(&demo_profile).map_err(|_| AppError::Internal)?;

    let (tenant_id, owner_id) = match existing_tenant {
        Some(t) => {
            let existing_owner = user::Entity::find()
                .filter(user::Column::Email.eq("demo@tendyra.dev"))
                .one(db)
                .await?;
            let oid = match existing_owner {
                Some(u) => u.id,
                None => {
                    let uid = Uuid::now_v7();
                    let tid = t.id;
                    let hash = password_hash.clone();
                    with_actor_txn(db, Some(uid), move |txn| {
                        Box::pin(async move {
                            auth_repo::insert_user(
                                txn,
                                auth_repo::NewUser {
                                    id: uid,
                                    tenant_id: tid,
                                    email: "demo@tendyra.dev".to_string(),
                                    password_hash: hash,
                                    full_name: "Carlos Rojo".to_string(),
                                    role: Role::Owner.as_str().to_string(),
                                },
                            )
                            .await?;
                            Ok(())
                        })
                    })
                    .await?;
                    uid
                }
            };

            let tid = t.id;
            let current_profile = StoreProfileSettings::from_json(&t.settings);
            if current_profile.tagline.is_none() || current_profile.short_name.is_none() {
                let merged = demo_profile.merge_into_json(t.settings.clone())?;
                with_actor_txn(db, Some(oid), move |txn| {
                    Box::pin(async move {
                        let mut am: tenant::ActiveModel = t.into();
                        am.settings = Set(merged);
                        am.update(txn).await?;
                        Ok(())
                    })
                })
                .await?;
                tracing::info!(tenant_id = %tid, "enriched demo tenant settings");
            }

            (tid, oid)
        }
        None => {
            let tid = Uuid::now_v7();
            let uid = Uuid::now_v7();
            let hash = password_hash.clone();
            with_actor_txn(db, Some(uid), move |txn| {
                Box::pin(async move {
                    auth_repo::insert_tenant(
                        txn,
                        auth_repo::NewTenant {
                            id: tid,
                            slug: "demo".to_string(),
                            name: "Tacos El Rojo".to_string(),
                            business_type: "food".to_string(),
                            settings: demo_settings_json,
                        },
                    )
                    .await?;
                    auth_repo::insert_user(
                        txn,
                        auth_repo::NewUser {
                            id: uid,
                            tenant_id: tid,
                            email: "demo@tendyra.dev".to_string(),
                            password_hash: hash,
                            full_name: "Carlos Rojo".to_string(),
                            role: Role::Owner.as_str().to_string(),
                        },
                    )
                    .await?;
                    Ok(())
                })
            })
            .await?;
            (tid, uid)
        }
    };

    // Idempotent cashier user
    let existing_cashier = user::Entity::find()
        .filter(user::Column::Email.eq("cajero@tendyra.dev"))
        .one(db)
        .await?;
    if existing_cashier.is_none() {
        let cashier_id = Uuid::now_v7();
        let hash = password_hash;
        with_actor_txn(db, Some(owner_id), move |txn| {
            Box::pin(async move {
                auth_repo::insert_user(
                    txn,
                    auth_repo::NewUser {
                        id: cashier_id,
                        tenant_id,
                        email: "cajero@tendyra.dev".to_string(),
                        password_hash: hash,
                        full_name: "Lucía Morales".to_string(),
                        role: Role::Cashier.as_str().to_string(),
                    },
                )
                .await?;
                Ok(())
            })
        })
        .await?;
    }

    // Idempotent categories
    let existing_cats = cat_repo::list_by_tenant(db, tenant_id).await?;
    let mut cat_map: HashMap<String, Uuid> =
        existing_cats.into_iter().map(|c| (c.slug, c.id)).collect();

    for c in CATEGORIES {
        if !cat_map.contains_key(c.slug) {
            let cid = Uuid::now_v7();
            let slug = c.slug.to_string();
            let name = c.name.to_string();
            let pos = c.position;
            with_actor_txn(db, Some(owner_id), move |txn| {
                Box::pin(async move {
                    cat_repo::insert(
                        txn,
                        cat_repo::NewCategory {
                            id: cid,
                            tenant_id,
                            name,
                            slug,
                            description: None,
                            position: pos,
                            is_active: true,
                        },
                    )
                    .await
                })
            })
            .await?;
            cat_map.insert(c.slug.to_string(), cid);
        }
    }

    // Idempotent products
    let existing_products = product::Entity::find()
        .filter(product::Column::TenantId.eq(tenant_id))
        .all(db)
        .await?;
    let existing_skus: std::collections::HashSet<String> = existing_products
        .into_iter()
        .filter_map(|p| p.sku)
        .collect();

    let mut inserted_count = 0usize;
    for p in seed_products() {
        if existing_skus.contains(p.sku) {
            continue;
        }
        let cat_id = cat_map.get(p.category_slug).copied();
        let pid = Uuid::now_v7();
        let sku = p.sku.to_string();
        let name = p.name.to_string();
        let description = p.description.to_string();
        let price_cents = p.price_cents;
        let cost_cents = p.cost_cents;
        let stock_qty = p.stock_qty;
        let low_stock_threshold = p.low_stock_threshold;
        let attributes = p.attributes;

        with_actor_txn(db, Some(owner_id), move |txn| {
            Box::pin(async move {
                prod_repo::insert_product(
                    txn,
                    prod_repo::NewProduct {
                        id: pid,
                        tenant_id,
                        category_id: cat_id,
                        sku: Some(sku),
                        name,
                        description: Some(description),
                        price_cents,
                        cost_cents: Some(cost_cents),
                        track_stock: true,
                        low_stock_threshold,
                        attributes,
                        image_url: None,
                        is_active: true,
                    },
                )
                .await?;

                if stock_qty > 0 {
                    prod_repo::insert_movement(
                        txn,
                        prod_repo::NewMovement {
                            id: Uuid::now_v7(),
                            tenant_id,
                            product_id: pid,
                            qty_delta: stock_qty,
                            reason: "purchase".to_string(),
                            note: Some("Initial demo seed stock".to_string()),
                            actor_user_id: Some(owner_id),
                        },
                    )
                    .await?;
                }
                Ok(())
            })
        })
        .await?;
        inserted_count += 1;
    }

    tracing::info!(
        tenant_slug = "demo",
        products_inserted = inserted_count,
        "seed completed"
    );
    Ok(())
}
