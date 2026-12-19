output "web_url" {
  description = "Public canonical web URL through the existing custom domain mapping."
  value       = "https://${google_cloud_run_domain_mapping.root.name}"
}
output "api_url" {
  value = google_cloud_run_v2_service.api.uri
}
