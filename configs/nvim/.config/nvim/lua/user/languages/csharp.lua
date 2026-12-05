require("user.types")

---@type Language
local M = {}

-- Prefer REPL layout for C# debugging
M.dap_layout = 2

M.lsps = {
    {
        mason_name = "roslyn",
        lsp_name = "roslyn",
        config = {
            -- Mason's `roslyn` package requires logging options that the
            -- roslyn.nvim default command does not pass.
            cmd = {
                vim.fn.stdpath("data") .. "/mason/bin/roslyn",
                "--stdio",
                "--logLevel",
                "Information",
                "--extensionLogDirectory",
                vim.fn.stdpath("log") .. "/roslyn",
            },
        },

    }
}

M.filetypes = { "cs" }
M.treesitter_parsers = { "c_sharp" }

M.formatters = {
    {
        name = "csharpier",
        mason_name = "csharpier",
    }
}

local function find_project_root()
    local current_dir = vim.fn.expand('%:p:h')
    while current_dir ~= '/' do
        if vim.fn.glob(current_dir .. '/*.csproj') ~= '' or vim.fn.glob(current_dir .. '/*.sln') ~= '' then
            return current_dir
        end
        current_dir = vim.fn.fnamemodify(current_dir, ':h')
    end
    return vim.fn.getcwd()  -- fallback to cwd if not found
end

-- DAP keymap override for C# files (build before debugging)
vim.api.nvim_create_autocmd("FileType", {
    pattern = "cs",
    callback = function()
        vim.cmd.compiler("dotnet")

        -- Override <leader>dc to build then debug
        vim.keymap.set("n", "<leader>dc", function()
            local dap = require('dap')
            local cwd = find_project_root()
            local output = {}
            vim.fn.jobstart({"dotnet", "build"}, {
                cwd = cwd,
                on_stdout = function(_, data)
                    if data then
                        for _, line in ipairs(data) do
                            if line ~= "" then table.insert(output, line) end
                        end
                    end
                end,
                on_stderr = function(_, data)
                    if data then
                        for _, line in ipairs(data) do
                            if line ~= "" then table.insert(output, line) end
                        end
                    end
                end,
                on_exit = function(_, code)
                    if code == 0 then
                        -- Just start debugging, listener will open correct layout
                        dap.continue()
                    else
                        vim.notify("Build failed:\n" .. table.concat(output, "\n"), vim.log.levels.ERROR)
                    end
                end
            })
        end, { buffer = true, desc = "Build and continue debugging (C#)" })
    end
})

return M;
