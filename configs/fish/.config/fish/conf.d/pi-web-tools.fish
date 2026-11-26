# Public search endpoints for pi-web-tools. Preserve explicit overrides.
if not set -q PI_WEB_TOOLS_EXA_ENDPOINT
    set -gx PI_WEB_TOOLS_EXA_ENDPOINT "https://mcp.exa.ai/mcp"
end

if not set -q PI_WEB_TOOLS_PARALLEL_ENDPOINT
    set -gx PI_WEB_TOOLS_PARALLEL_ENDPOINT "https://search.parallel.ai/mcp"
end
