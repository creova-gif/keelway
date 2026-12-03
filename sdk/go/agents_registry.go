package keelway

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
)

type AgentRegistryRecord struct {
	ID          int64  `json:"id"`
	Name        string `json:"name"`
	Version     string `json:"version"`
	Owner       string `json:"owner"`
	Description string `json:"description,omitempty"`
	Digest      string `json:"digest"`
	Enabled     bool   `json:"enabled"`
	CreatedAt   string `json:"created_at,omitempty"`
	UpdatedAt   string `json:"updated_at,omitempty"`
}

type AgentRegistryListResponse struct {
	Manifests []AgentRegistryRecord `json:"manifests"`
}

type AgentRegistryToggleResponse struct {
	ID        int64  `json:"id"`
	Enabled   bool   `json:"enabled"`
	UpdatedAt string `json:"updated_at,omitempty"`
}

type AgentsService struct{ client *Client }

func (s *AgentsService) ListRegistry(ctx context.Context, enabledOnly bool) (*AgentRegistryListResponse, error) {
	var out AgentRegistryListResponse
	query := url.Values{}
	if enabledOnly {
		query.Set("enabled_only", "true")
	}
	if err := s.client.doJSON(ctx, http.MethodGet, "/v1/agents/registry", query, nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (s *AgentsService) ToggleManifest(ctx context.Context, name, version string, enabled bool) (*AgentRegistryToggleResponse, error) {
	path := fmt.Sprintf("/v1/agents/registry/%s/%s/toggle", url.PathEscape(name), url.PathEscape(version))
	var out AgentRegistryToggleResponse
	if err := s.client.doJSON(ctx, http.MethodPost, path, nil, map[string]any{"enabled": enabled}, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// --- KEEL-COMP-001 §8: Agent Builder Template Bundles ---

type AgentTemplateCatalogEntry struct {
	TemplateID   string         `json:"template_id"`
	Name         string         `json:"name,omitempty"`
	Description  string         `json:"description,omitempty"`
	Autonomy     string         `json:"autonomy,omitempty"`
	BundleSchema string         `json:"bundle_schema,omitempty"`
	Security     map[string]any `json:"security,omitempty"`
}

type AgentTemplateCatalogResponse struct {
	Schema              string                      `json:"schema"`
	TemplateCount       int                         `json:"template_count"`
	AllSecurityVerified bool                        `json:"all_security_verified"`
	Templates           []AgentTemplateCatalogEntry `json:"templates"`
}

type ExportAgentTemplatesRequest struct {
	OutputDir string `json:"output_dir,omitempty"`
	Author    string `json:"author,omitempty"`
}

type ExportAgentTemplatesResponse struct {
	Status              string                       `json:"status"`
	OutputDir           string                       `json:"output_dir"`
	CatalogFile         string                       `json:"catalog_file"`
	TemplateCount       int                          `json:"template_count"`
	AllSecurityVerified bool                         `json:"all_security_verified"`
	Catalog             AgentTemplateCatalogResponse `json:"catalog"`
}

type InstallAgentTemplateRequest struct {
	TemplateID string         `json:"template_id,omitempty"`
	PackageID  string         `json:"package_id,omitempty"`
	TargetDir  string         `json:"target_dir,omitempty"`
	Name       string         `json:"name,omitempty"`
	Author     string         `json:"author,omitempty"`
	Overrides  map[string]any `json:"overrides,omitempty"`
}

type InstallAgentTemplateResponse struct {
	Status       string   `json:"status"`
	TemplateID   string   `json:"template_id"`
	PackageID    string   `json:"package_id,omitempty"`
	TargetDir    string   `json:"target_dir"`
	Signature    string   `json:"signature,omitempty"`
	SignerKeyID  string   `json:"signer_key_id,omitempty"`
	FilesWritten []string `json:"files_written,omitempty"`
	AgentName    string   `json:"agent_name,omitempty"`
	AgentVersion string   `json:"agent_version,omitempty"`
}

func (s *AgentsService) TemplateCatalog(ctx context.Context) (*AgentTemplateCatalogResponse, error) {
	var out AgentTemplateCatalogResponse
	if err := s.client.doJSON(ctx, http.MethodGet, "/v1/agent/builder/templates/catalog", nil, nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (s *AgentsService) ExportTemplates(ctx context.Context, req ExportAgentTemplatesRequest) (*ExportAgentTemplatesResponse, error) {
	var out ExportAgentTemplatesResponse
	if err := s.client.doJSON(ctx, http.MethodPost, "/v1/agent/builder/templates/export", nil, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (s *AgentsService) InstallTemplate(ctx context.Context, req InstallAgentTemplateRequest) (*InstallAgentTemplateResponse, error) {
	var out InstallAgentTemplateResponse
	if err := s.client.doJSON(ctx, http.MethodPost, "/v1/agent/builder/templates/install", nil, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}
