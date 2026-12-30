/**
 * Loads and validates agents-radar configuration from config.yml.
 * Falls back to built-in defaults if the file is missing or a section is absent.
 */

import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import type { RepoConfig } from "./github.ts";

// ---------------------------------------------------------------------------
// Schema types
// ---------------------------------------------------------------------------

interface RawRepoEntry {
  id: string;
  repo: string;
  name: string;
  paginated?: boolean;
  discussions?: boolean;
}

interface RawConfig {
  cli_repos?: RawRepoEntry[];
  skills_repo?: string;
  ade?: RawRepoEntry;
  ade_peers?: RawRepoEntry[];
  infra_repos?: RawRepoEntry[];
}

export interface RadarConfig {
  cliRepos: RepoConfig[];
  skillsRepo?: string;
  ade?: RepoConfig;
  adePeers: RepoConfig[];
  infraRepos: RepoConfig[];
}

// ---------------------------------------------------------------------------
// Defaults (mirrors the original hard-coded values)
// ---------------------------------------------------------------------------

const DEFAULT_CLI_REPOS: RepoConfig[] = [
  { id: "claude-code", repo: "anthropics/claude-code", name: "Claude Code" },
  { id: "codex", repo: "openai/codex", name: "OpenAI Codex", discussions: true },
  { id: "antigravity-cli", repo: "google-antigravity/antigravity-cli", name: "Antigravity CLI" },
  { id: "opencode", repo: "anomalyco/opencode", name: "OpenCode" },
  { id: "pi", repo: "earendil-works/pi", name: "Pi", discussions: true },
];

// Inference engines, gateways and fine-tuning frameworks — the layer the CLI
// agents run on top of. High daily volume, so most are paginated.
const DEFAULT_INFRA_REPOS: RepoConfig[] = [
  { id: "vllm", repo: "vllm-project/vllm", name: "vLLM", paginated: true },
  { id: "sglang", repo: "sgl-project/sglang", name: "SGLang", paginated: true },
  { id: "llama-cpp", repo: "ggml-org/llama.cpp", name: "llama.cpp", paginated: true },
  { id: "ollama", repo: "ollama/ollama", name: "Ollama" },
  { id: "litellm", repo: "BerriAI/litellm", name: "LiteLLM", paginated: true },
  { id: "unsloth", repo: "unslothai/unsloth", name: "Unsloth", paginated: true },
];

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------

export function toRepoConfig(e: RawRepoEntry): RepoConfig {
  return {
    id: e.id,
    repo: e.repo,
    name: e.name,
    ...(e.paginated ? { paginated: true } : {}),
    ...(e.discussions ? { discussions: true } : {}),
  };
}

export function loadConfig(configPath = "config.yml"): RadarConfig {
  const resolved = path.resolve(configPath);

  if (!fs.existsSync(resolved)) {
    console.log(`[config] ${configPath} not found — using built-in defaults.`);
    return {
      cliRepos: DEFAULT_CLI_REPOS,
      skillsRepo: undefined,
      ade: undefined,
      adePeers: [],
      infraRepos: DEFAULT_INFRA_REPOS,
    };
  }

  const raw = yaml.load(fs.readFileSync(resolved, "utf-8")) as RawConfig;

  const cliRepos =
    Array.isArray(raw?.cli_repos) && raw.cli_repos.length > 0
      ? raw.cli_repos.map(toRepoConfig)
      : DEFAULT_CLI_REPOS;

  const skillsRepo =
    typeof raw?.skills_repo === "string" && raw.skills_repo.trim() ? raw.skills_repo.trim() : undefined;

  const ade = raw?.ade?.id && raw.ade.repo ? toRepoConfig(raw.ade) : undefined;

  const adePeers = Array.isArray(raw?.ade_peers) ? raw.ade_peers.map(toRepoConfig) : [];

  const infraRepos =
    Array.isArray(raw?.infra_repos) && raw.infra_repos.length > 0
      ? raw.infra_repos.map(toRepoConfig)
      : DEFAULT_INFRA_REPOS;

  console.log(
    `[config] Loaded from ${configPath}: ` +
      `${cliRepos.length} CLI repos, ${adePeers.length} ADE peers, ${infraRepos.length} infra repos`,
  );

  return { cliRepos, skillsRepo, ade, adePeers, infraRepos };
}
