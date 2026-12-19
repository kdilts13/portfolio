locals {
  repo_path = "${var.region}-docker.pkg.dev/${var.project_id}/${var.ar_repo}"
}

# Enable required services (idempotent)
resource "google_project_service" "services" {
  for_each = toset([
    "run.googleapis.com",
    "artifactregistry.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "sts.googleapis.com",
    "secretmanager.googleapis.com",
    "firebase.googleapis.com",
    "firestore.googleapis.com",
    "identitytoolkit.googleapis.com",
  ])
  service            = each.value
  disable_on_destroy = false
}

# Artifact Registry repo (if not yet created)
resource "google_artifact_registry_repository" "apps" {
  location      = var.region
  repository_id = var.ar_repo
  format        = "DOCKER"
  description   = "Containers for portfolio apps"
  lifecycle {
    prevent_destroy = true
  }

  cleanup_policy_dry_run = false

  cleanup_policies {
    id     = "delete-old-versions"
    action = "DELETE"

    condition {
      tag_state  = "ANY"
      older_than = "86400s"
    }
  }

  cleanup_policies {
    id     = "keep-latest"
    action = "KEEP"

    most_recent_versions {
      keep_count = 10
    }
  }
}

# Runtime service accounts (Cloud Run)
resource "google_service_account" "run_api" {
  account_id   = "run-api"
  display_name = "Cloud Run API runtime"
  lifecycle {
    prevent_destroy = true
  }
}

resource "google_service_account" "run_web" {
  account_id   = "run-web"
  display_name = "Cloud Run Web runtime"
  lifecycle {
    prevent_destroy = true
  }
}

# Secret Manager container for the portfolio API's OpenAI key.
# The secret value itself is added separately with gcloud so it is not stored
# in Terraform state.
resource "google_secret_manager_secret" "openai_api_key" {
  secret_id = "portfolio-api-openai-key"

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.services]
}

# Allow the Cloud Run API runtime service account to read the secret.
resource "google_secret_manager_secret_iam_member" "openai_api_key_accessor" {
  secret_id = google_secret_manager_secret.openai_api_key.id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.run_api.email}"
}

resource "google_secret_manager_secret_iam_member" "openai_api_key_deployer_admin" {
  secret_id = google_secret_manager_secret.openai_api_key.id
  role      = "roles/secretmanager.admin"
  member    = "serviceAccount:${var.deployer_sa}"
}

# Grant Firestore access to API runtime
resource "google_project_iam_member" "api_datastore_user" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.run_api.email}"
}

# Cloud Run services
resource "google_cloud_run_v2_service" "api" {
  name     = "api"
  location = var.region

  lifecycle {
    ignore_changes = [
      client,
      client_version,
    ]
  }

  template {
    service_account = google_service_account.run_api.email

    # Scale-to-zero + cap max instances
    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }

    containers {
      image = "${local.repo_path}/${var.api_image}:latest"

      env {
        name  = "SPRING_PROFILES_ACTIVE"
        value = "prod"
      }

      env {
        name  = "APP_AI_ENABLED"
        value = "true"
      }

      env {
        name = "APP_OPENAI_API_KEY"

        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.openai_api_key.secret_id
            version = "latest"
          }
        }
      }
    }
  }

  depends_on = [google_artifact_registry_repository.apps]
}

resource "google_cloud_run_v2_service" "web" {
  # The locked 5.45.2 provider exposes this endpoint control only in google-beta.
  provider             = google-beta
  name                 = "web"
  location             = var.region
  launch_stage         = "BETA"
  default_uri_disabled = true

  lifecycle {
    ignore_changes = [
      client,
      client_version,
    ]
  }

  template {
    service_account = google_service_account.run_web.email

    # Scale-to-zero + cap max instances
    scaling {
      min_instance_count = 0
      max_instance_count = 3
    }

    containers {
      image = "${local.repo_path}/${var.web_image}:latest"

      env {
        name  = "NODE_ENV"
        value = "production"
      }

      env {
        name  = "API_BASE"
        value = "https://api-y3wnybmuqa-uc.a.run.app"
      }
    }
  }

  depends_on = [google_artifact_registry_repository.apps]
}


# Allow unauthenticated access (optional to include project; harmless)
resource "google_cloud_run_v2_service_iam_member" "web_invoker_all" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.web.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# Allow ONLY the web Cloud Run service account to call the API service
resource "google_cloud_run_v2_service_iam_binding" "api_invokers" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.api.name
  role     = "roles/run.invoker"
  members = [
    "serviceAccount:${google_service_account.run_web.email}",
  ]
}

# Service account for deploying Firebase/Firestore rules from CI
resource "google_service_account" "firebase_rules_deployer" {
  account_id   = "firebase-rules-deployer"
  display_name = "Firebase Rules deployer (CI)"

  lifecycle {
    prevent_destroy = true
  }
}

# IAM role so it can deploy Firestore / Firebase rules
resource "google_project_iam_member" "firebase_rules_admin" {
  project = var.project_id
  role    = "roles/firebaserules.admin"
  member  = "serviceAccount:${google_service_account.firebase_rules_deployer.email}"
}

# IAM role so it can call the Service Usage API (needed by firebase CLI)
resource "google_project_iam_member" "firebase_rules_serviceusage_viewer" {
  project = var.project_id
  role    = "roles/serviceusage.serviceUsageViewer"
  member  = "serviceAccount:${google_service_account.firebase_rules_deployer.email}"
}
