vim.g.mapleader = " "
vim.g.maplocalleader = " "
vim.g.vimwiki_list = {
	{
		path = "~/Dropbox/wiki",
		syntax = "markdown",
		ext = "md",
	},
}
require("user.options")
require("user.types")

-- -----------------------------
-- Plugins
-- -----------------------------
vim.pack.add({
	{ src = "https://github.com/catppuccin/nvim", name = "catppuccin" },
	{ src = "https://github.com/rose-pine/neovim", name = "rose-pine" },
	{ src = "https://github.com/sainnhe/gruvbox-material" },
	{ src = "https://github.com/echasnovski/mini.surround" },
	{ src = "https://github.com/echasnovski/mini.comment" },
	{ src = "https://github.com/vimwiki/vimwiki" },
	{ src = "https://github.com/nvim-treesitter/nvim-treesitter" },
	{ src = "https://github.com/Saghen/blink.cmp", version = "v1.6.0" },
	{ src = "https://github.com/L3MON4D3/LuaSnip" },
	{ src = "https://github.com/danymat/neogen" },
	-- LSP
	{ src = "https://github.com/neovim/nvim-lspconfig" },
	{ src = "https://github.com/mason-org/mason.nvim" },
	{ src = "https://github.com/Hoffs/omnisharp-extended-lsp.nvim" },
	-- Formatting
	{ src = "https://github.com/stevearc/conform.nvim" },
	-- DAP
	{ src = "https://github.com/mfussenegger/nvim-dap" },
	{ src = "https://github.com/rcarriga/nvim-dap-ui" },
	{ src = "https://github.com/nvim-neotest/nvim-nio" }, -- Required dependency for nvim-dap-ui
	-- Dependencies
	{ src = "https://github.com/nvim-lua/plenary.nvim" },
	-- Telescope
	{ src = "https://github.com/nvim-telescope/telescope.nvim" },
	{ src = "https://github.com/nvim-telescope/telescope-fzf-native.nvim" },
	{ src = "https://github.com/sindrets/diffview.nvim" },
	-- Harpoon 2
	{ src = "https://github.com/ThePrimeagen/harpoon", version = "harpoon2" },
	-- Tmux navigation
	{ src = "https://github.com/christoomey/vim-tmux-navigator" },
	-- Markdown preview
	{ src = "https://github.com/iamcco/markdown-preview.nvim" },
	-- PR review file syntax/highlighting/folding (*.prr)
	{ src = "https://github.com/danobi/prr" },
})
-- local packages
vim.cmd.packadd("netcoredbg-macOS-arm64.nvim") -- Vendored version with improvements
-- vim.pack.update();

-- Mini
require("mini.comment").setup()
require("mini.surround").setup({
	mappings = {
		replace = "sc", -- Replace surrounding, originally sr
	},
})

-- Neogen (documentation generator)
require("neogen").setup({
	enabled = true,
	languages = {
		typescript = {
			template = {
				annotation_convention = "jsdoc",
			},
		},
		javascript = {
			template = {
				annotation_convention = "jsdoc",
			},
		},
	},
})

vim.keymap.set("n", "<leader>dg", require("neogen").generate, { desc = "Generate documentation" })

-- Harpoon 2
local harpoon = require("harpoon")
harpoon:setup({})

vim.keymap.set("n", "<leader>a", function()
	harpoon:list():add()
end, { desc = "Add file to Harpoon" })
vim.keymap.set("n", "<leader>e", function()
	harpoon.ui:toggle_quick_menu(harpoon:list())
end)
vim.keymap.set("n", "<leader>h", function()
	harpoon:list():select(1)
end, { desc = "Select Harpoon item 1" })
vim.keymap.set("n", "<leader>j", function()
	harpoon:list():select(2)
end, { desc = "Select Harpoon item 2" })
vim.keymap.set("n", "<leader>k", function()
	harpoon:list():select(3)
end, { desc = "Select Harpoon item 3" })
vim.keymap.set("n", "<leader>l", function()
	harpoon:list():select(4)
end, { desc = "Select Harpoon item 4" })

-- Replace at specific harpoon positions
vim.keymap.set("n", "<leader>ah", function()
	harpoon:list():replace_at(1)
end, { desc = "Replace Harpoon item 1" })
vim.keymap.set("n", "<leader>aj", function()
	harpoon:list():replace_at(2)
end, { desc = "Replace Harpoon item 2" })
vim.keymap.set("n", "<leader>ak", function()
	harpoon:list():replace_at(3)
end, { desc = "Replace Harpoon item 3" })
vim.keymap.set("n", "<leader>al", function()
	harpoon:list():replace_at(4)
end, { desc = "Replace Harpoon item 4" })

-- Find
-- -----------------------------
require("telescope").setup({
	defaults = {
		layout_strategy = "bottom_pane",
		layout_config = {
			height = 0.4,
		},
	},
	extensions = {
		fzf = {
			fuzzy = true,
			override_generic_sorter = true,
			override_file_sorter = true,
			case_mode = "smart_case",
		},
	},
})
require("telescope").load_extension("fzf") -- Uncomment after building fzf-native

---@type Language[]
local languages = {
	require("user.languages.lua"),
	require("user.languages.csharp"),
	require("user.languages.go"),
	require("user.languages.typescript"),
	require("user.languages.astro"),
	require("user.languages.css"),
	require("user.languages.zig"),
	require("user.languages.ocaml"),
	require("user.languages.html"),
	require("user.languages.md"),
	require("user.languages.beancount"),
	require("user.languages.git"),
}

-- Setup languages
for _, language in pairs(languages) do
	if type(language.setup) == "function" then
		language.setup()
	end
end

-- Treesitter (Neovim native)
-- -----------------------------
local treesitter_install = require("user.treesitter_install")
local treesitter_filetypes = {}
local treesitter_parsers = {}

for _, language in pairs(languages) do
	if type(language.filetypes) == "table" then
		for _, filetype in ipairs(language.filetypes) do
			treesitter_filetypes[filetype] = true
		end
	end

	if type(language.treesitter_parsers) == "table" then
		for _, parser in ipairs(language.treesitter_parsers) do
			treesitter_parsers[parser] = true
		end
	end
end

local treesitter_patterns = {}
for filetype, _ in pairs(treesitter_filetypes) do
	table.insert(treesitter_patterns, filetype)
end

if #treesitter_patterns > 0 then
	vim.api.nvim_create_autocmd("FileType", {
		pattern = treesitter_patterns,
		callback = function(args)
			pcall(vim.treesitter.start, args.buf)
		end,
	})
end

treesitter_install.ensure_installed(vim.tbl_keys(treesitter_parsers))

-- Build DAP layout preference map from languages
local dap_layout_map = {}
for _, language in pairs(languages) do
	if language.dap_layout and language.filetypes then
		for _, ft in ipairs(language.filetypes) do
			dap_layout_map[ft] = language.dap_layout
		end
	end
end

-- Mason (needed for both LSP and formatters)
-- -----------------------------
require("mason").setup()
local mason_utils = require("user.mason")

-- Conform (Formatting)
-- -----------------------------
local conform = require("conform")

-- Build formatters_by_ft from language configs
local formatters_by_ft = {}
local custom_formatters = {}
local formatters_to_install = {} -- Set of unique formatter packages to install

for _, language in pairs(languages) do
	if type(language.formatters) == "table" and type(language.filetypes) == "table" then
		-- Collect unique formatters to install
		for _, formatter_config in ipairs(language.formatters) do
			if formatter_config.mason_name then
				formatters_to_install[formatter_config.mason_name] = true
			end

			-- Store custom formatter options
			if formatter_config.options then
				custom_formatters[formatter_config.name] = formatter_config.options
			end
		end

		-- Map formatters to filetypes
		local formatter_names = {}
		for _, formatter_config in ipairs(language.formatters) do
			table.insert(formatter_names, formatter_config.name)
		end

		for _, filetype in ipairs(language.filetypes) do
			formatters_by_ft[filetype] = formatter_names
		end
	end
end

-- Install unique formatters via Mason
for formatter_name, _ in pairs(formatters_to_install) do
	mason_utils.install(formatter_name)
end

conform.setup({
	formatters_by_ft = formatters_by_ft,
	formatters = custom_formatters,
	format_on_save = {
		timeout_ms = 1000,
		lsp_format = "fallback", -- Use LSP formatting as fallback
	},
	notify_on_error = true,
	notify_no_formatters = false, -- Less noisy for languages without formatters
})

vim.filetype.add({
	extension = {
		mdx = "mdx",
		shtml = "superhtml",
		zon = "zon",
		beancount = "beancount",
		bean = "beancount",
	},
})

-- LSP
-- -----------------------------
local function set_inlay_hints(enabled, bufnr)
	local ok = pcall(vim.lsp.inlay_hint.enable, enabled, { bufnr = bufnr })
	if not ok then
		ok = pcall(vim.lsp.inlay_hint.enable, bufnr, enabled)
	end
	if ok then
		vim.b[bufnr].inlay_hints_enabled = enabled
	end
end

local function inlay_hints_enabled(bufnr)
	if vim.lsp.inlay_hint.is_enabled then
		local ok, enabled = pcall(vim.lsp.inlay_hint.is_enabled, { bufnr = bufnr })
		if ok then
			return enabled
		end

		ok, enabled = pcall(vim.lsp.inlay_hint.is_enabled, bufnr)
		if ok then
			return enabled
		end
	end

	return vim.b[bufnr].inlay_hints_enabled == true
end

-- Global defaults for all servers
function on_attach(client, bufnr)
	-- "grn" is mapped in Normal mode to vim.lsp.buf.rename()
	-- "gra" is mapped in Normal and Visual mode to vim.lsp.buf.code_action()
	-- "grr" is mapped in Normal mode to vim.lsp.buf.references()
	-- "gri" is mapped in Normal mode to vim.lsp.buf.implementation()
	-- "grt" is mapped in Normal mode to vim.lsp.buf.type_definition()
	-- "gO" is mapped in Normal mode to vim.lsp.buf.document_symbol()
	-- CTRL-S is mapped in Insert mode to vim.lsp.buf.signature_help()

	vim.keymap.set("n", "gd", vim.lsp.buf.definition, { buffer = bufnr, desc = "Go to definition" })
	vim.keymap.set("n", "K", vim.lsp.buf.hover, { buffer = bufnr, desc = "Hover documentation" })
	vim.keymap.set("n", "<leader>ca", vim.lsp.buf.code_action, { buffer = bufnr, desc = "Code action" })
	vim.keymap.set("n", "gl", vim.diagnostic.open_float, { desc = "[G]et [L]ine diagnostics" })

	-- Keep LSP inlay hints disabled by default; <leader>li toggles them on/off.
	if client.server_capabilities.inlayHintProvider and vim.lsp.inlay_hint and vim.lsp.inlay_hint.enable then
		vim.keymap.set("n", "<leader>li", function()
			set_inlay_hints(not inlay_hints_enabled(bufnr), bufnr)
		end, { buffer = bufnr, desc = "Toggle inlay hints" })

		set_inlay_hints(false, bufnr)
	end
end

-- Make on_attach available globally for language configs
_G.default_on_attach = on_attach

vim.lsp.config("*", {
	root_markers = { ".git", "package.json" },
	capabilities = (function()
		local capabilities = require("blink.cmp").get_lsp_capabilities()
		capabilities.textDocument.foldingRange = {
			dynamicRegistration = false,
			lineFoldingOnly = true,
		}
		return capabilities
	end)(),
	on_attach = on_attach,
})

-- Install and configure each language
for _, language in pairs(languages) do
	if type(language.lsps) == "table" then
		for _, lsp in pairs(language.lsps) do
			if lsp.config then
				-- If the language config doesn't provide on_attach, use the default
				if not lsp.config.on_attach then
					lsp.config.on_attach = on_attach
				end
				vim.lsp.config(lsp.lsp_name, lsp.config)
			else
				vim.lsp.config(lsp.lsp_name, { on_attach = on_attach })
			end

			if lsp.mason_name then
				mason_utils.install(lsp.mason_name, lsp.mason_version)
			end

			vim.lsp.enable(lsp.lsp_name)
		end
	end
end

-- Completion
-- -----------------------------
require("blink.cmp").setup({
	keymap = {
		preset = "default",
		-- Override any conflicting keymaps
		["<C-space>"] = { "show", "show_documentation", "hide_documentation" },
		["<C-e>"] = { "hide" },
		["<C-y>"] = { "select_and_accept" },
	},
	appearance = {
		use_nvim_cmp_as_default = false, -- Don't use nvim-cmp styling
	},
	completion = {
		accept = {
			auto_brackets = {
				enabled = true,
			},
		},
		menu = {
			draw = {
				treesitter = { "lsp" },
			},
		},
	},
	fuzzy = {
		prebuilt_binaries = {
			force_version = "v1.6.0", -- specify exact version here
		},
	},
})

-- Disable built-in completion sources
vim.opt.completeopt = { "menu", "menuone", "noselect" }
vim.opt.complete = ""
vim.opt.shortmess:append("c")

-- Disable omnifunc for all filetypes
vim.api.nvim_create_autocmd("FileType", {
	pattern = "*",
	callback = function()
		vim.opt_local.omnifunc = ""
	end,
})

-- Dap
-- -----------------------------
local dap = require("dap")
local dapui = require("dapui")

-- Minimal UI setup from article
dapui.setup({
	expand_lines = true,
	controls = { enabled = false }, -- no extra play/step buttons
	floating = { border = "rounded" },
	render = {
		max_type_length = 60,
		max_value_lines = 200,
	},
	-- Layout 1: Default for most languages (console + scopes)
	-- Layout 2: REPL-based for .NET, Go (repl + scopes)
	layouts = {
		-- Layout 1: Default (console-based output)
		{
			elements = {
				{ id = "scopes", size = 0.6 }, -- 60% for variables
				{ id = "console", size = 0.4 }, -- 40% for console output
			},
			size = 20,
			position = "bottom",
		},
		-- Layout 2: REPL-based (for .NET, Go)
		{
			elements = {
				{ id = "scopes", size = 0.6 }, -- 60% for variables
				{ id = "repl", size = 0.4 }, -- 40% for REPL output
			},
			size = 20,
			position = "bottom",
		},
		-- Layout 3: Variables and debugger output in a right-side panel.
		{
			elements = {
				{ id = "scopes", size = 0.6 },
				{ id = "repl", size = 0.4 },
			},
			size = 0.5,
			position = "right",
		},
	},
})

-- Auto-open/close UI (layout based on language preference)
dap.listeners.after.event_initialized["dapui_config"] = function()
	local ft = vim.bo.filetype
	local preferred_layout = dap_layout_map[ft] or 1 -- Default to layout 1 (console)
	dapui.open({ layout = preferred_layout })
end
dap.listeners.before.event_terminated["dapui_config"] = function()
	dapui.close()
end
dap.listeners.before.event_exited["dapui_config"] = function()
	dapui.close()
end

-- Keymaps
vim.keymap.set({ "n", "v" }, "<leader>dw", function()
	require("dapui").eval(nil, { enter = true })
end, { noremap = true, silent = true, desc = "Add word under cursor to Watches" })

vim.keymap.set({ "n", "v" }, "<leader>dh", function()
	require("dapui").eval()
end, {
	noremap = true,
	silent = true,
	desc = "Hover/eval value under cursor (quick inspection)",
})

-- Standard DAP keymaps (unchanged)
vim.keymap.set("n", "<space>db", dap.toggle_breakpoint)
vim.keymap.set("n", "<leader>dc", dap.continue)
vim.keymap.set("n", "<leader>di", dap.step_into)
vim.keymap.set("n", "<leader>do", dap.step_over)
vim.keymap.set("n", "<space>dC", dap.run_to_cursor)
vim.keymap.set("n", "<space>dT", dap.terminate)

require("netcoredbg-macOS-arm64").setup(require("dap"))

vim.keymap.set("x", "<leader>a", function()
	local selection = vim.fn.getregion(vim.fn.getpos("v"), vim.fn.getpos("."), { type = vim.fn.mode() })
	local path =
		vim.fn.fnamemodify(vim.api.nvim_buf_get_name(0), ":p"):gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;")
	local prompt = table.concat(
		vim.list_extend({
			"<source-file>" .. path .. "</source-file>",
			"<selected-code>",
		}, vim.list_extend(selection, { "</selected-code>", "", "" })),
		"\n"
	)
	local command = "pi --model claude-sonnet-4.5 --thinking off --no-session --no-extensions --no-skills"
		.. " --no-context-files --no-prompt-templates --no-themes"
	local pane = vim.trim(vim.fn.system({
		"tmux",
		"split-window",
		"-h",
		"-l",
		"30%",
		"-d",
		"-P",
		"-F",
		"#{pane_id}",
		command,
	}))

	if vim.v.shell_error ~= 0 or pane == "" then
		vim.notify("Failed to open Pi pane", vim.log.levels.ERROR)
		return
	end

	local buffer = "pi-prompt-" .. vim.fn.getpid()
	vim.fn.system({ "tmux", "set-buffer", "-b", buffer, prompt })
	vim.defer_fn(function()
		vim.fn.system({ "tmux", "paste-buffer", "-p", "-b", buffer, "-d", "-t", pane })
		vim.fn.system({ "tmux", "select-pane", "-t", pane })
	end, 1000)
end, { desc = "Ask Pi about selection" })

-- Snippets
-- -----------------------------
local ls = require("luasnip")
ls.setup({ enable_autosnippets = true })
require("luasnip.loaders.from_lua").load({ paths = { "~/.config/nvim/snippets/" } })

vim.keymap.set({ "i", "s" }, "<C-k>", function()
	print("LuaSnip keymap triggered!")
	if ls.expand_or_jumpable() then
		print("Expanding...")
		ls.expand_or_jump()
	else
		print("Nothing to expand")
	end
end, { desc = "Expand snippet" })

vim.keymap.set({ "i", "s" }, "<C-j>", function()
	if ls.jumpable(-1) then
		ls.jump(-1)
	end
end, { silent = true })

-- Navigate choices
vim.keymap.set({ "i", "s" }, "<C-c>", function()
	if ls.choice_active() then
		ls.change_choice(1)
	end
end, { silent = true })

-- Colors
-- -----------------------------
vim.cmd.packadd("gruvbox-material")
vim.g.gruvbox_material_background = "hard"
vim.g.gruvbox_material_foreground = "material"
vim.g.gruvbox_material_enable_italic = 1
vim.cmd("colorscheme gruvbox-material")

local function apply_black_background()
	local black = "#000000"
	local groups = {
		"Normal",
		"NormalNC",
		"SignColumn",
		"EndOfBuffer",
		"LineNr",
		"CursorLineNr",
		"NormalFloat",
		"FloatBorder",
		"Pmenu",
		"StatusLine",
		"StatusLineNC",
		"TabLine",
		"TabLineFill",
	}

	for _, group in ipairs(groups) do
		vim.api.nvim_set_hl(0, group, { bg = black })
	end

	vim.api.nvim_set_hl(0, "TabLineSel", { bg = "#d8a657", fg = black, bold = true })
end

apply_black_background()
vim.api.nvim_create_autocmd("ColorScheme", {
	pattern = "gruvbox-material",
	callback = apply_black_background,
})

-- -----------------------------
-- Keymaps
-- -----------------------------
local function find_mise_root(path)
	if not path or path == "" then
		return vim.uv.cwd()
	end

	local config = vim.fs.find({ "mise.local.toml", "mise.toml" }, {
		path = vim.fs.dirname(path),
		upward = true,
	})[1]

	return config and vim.fs.dirname(config) or vim.fn.fnamemodify(path, ":p:h")
end

local function run_mise_command(args)
	local root = find_mise_root(vim.api.nvim_buf_get_name(0))
	vim.cmd("belowright 15new")
	vim.fn.termopen(args(root))
	vim.cmd.startinsert()
end

local function run_mise_task(task)
	run_mise_command(function(root)
		return { "mise", "-C", root, "run", task }
	end)
end

vim.keymap.set("n", "<leader>o", ":update<CR> :source<CR>")
vim.keymap.set("n", "<leader>x", ":make<CR>", { desc = "Run :make" })
vim.keymap.set("n", "<leader>mb", function()
	run_mise_command(function(root)
		return { "mise", "-C", root, "exec", "--", "zig", "build" }
	end)
end, { desc = "Mise Zig build" })
vim.keymap.set("n", "<leader>mr", function()
	run_mise_task("run")
end, { desc = "Mise run" })
vim.keymap.set("n", "<leader>mt", function()
	run_mise_task("test")
end, { desc = "Mise test" })

-- Copy/cut
vim.keymap.set("x", "<leader>p", [["_dP]], { desc = "Paste without yank" })
vim.keymap.set("n", "<leader>d", '"_d', { desc = "Delete without yank" })
vim.keymap.set({ "n", "v", "x" }, "<leader>y", '"+y', { desc = "Copy to system clipboard" })
vim.keymap.set({ "n", "v", "x" }, "<leader>d", '"+d', { desc = "Delete to system clipboard" })
vim.keymap.set("n", "<leader>du", function()
	local dapui = require("dapui")
	if dapui.is_open() then
		dapui.close()
	else
		local preferred_layout = dap_layout_map[vim.bo.filetype] or 1
		dapui.open({ layout = preferred_layout })
	end
end, { desc = "Toggle DAP UI" })

-- Move text
vim.keymap.set("v", "J", ":m '>+1<CR>gv=gv", { desc = "Move selected up" })
vim.keymap.set("v", "K", ":m '<-2<CR>gv=gv", { desc = "Move selected down" })

-- Replace
vim.keymap.set(
	"n",
	"<leader>rw",
	[[:%s/\<<C-r><C-w>\>/<C-r><C-w>/gI<Left><Left><Left>]],
	{ desc = "Replace word undeder cursor" }
)

-- Screen moving
vim.keymap.set("n", "<C-u>", "<C-u>zz", { desc = "Center screen when going up" })
vim.keymap.set("n", "<C-d>", "<C-d>zz", { desc = "Center screen when going down" })
vim.keymap.set("n", "n", " nzz", { desc = "Center screen when moving through results" })

vim.keymap.set("n", "-", ":Ex<CR>", { desc = "Center screen when moving through results" })

-- Lsp
vim.keymap.set("n", "<leader>lf", function()
	require("conform").format({ lsp_format = "fallback" })
end, { desc = "Format buffer" })

local telescope = require("telescope.builtin")

local function find_files_near_current_buffer()
	local current_file = vim.api.nvim_buf_get_name(0)
	if current_file == "" then
		telescope.find_files()
		return
	end

	local cwd = (vim.uv or vim.loop).cwd()
	local current_dir = vim.fs.dirname(vim.fs.normalize(current_file))
	local current_parts = vim.split(current_dir, "/", { plain = true, trimempty = true })
	local distance_cache = {}

	local function directory_distance(path)
		if distance_cache[path] then
			return distance_cache[path]
		end

		local absolute_path = path:sub(1, 1) == "/" and path or (cwd .. "/" .. path)
		local candidate_dir = vim.fs.dirname(vim.fs.normalize(absolute_path))
		local candidate_parts = vim.split(candidate_dir, "/", { plain = true, trimempty = true })

		local common = 0
		for index = 1, math.min(#current_parts, #candidate_parts) do
			if current_parts[index] ~= candidate_parts[index] then
				break
			end
			common = index
		end

		local distance = (#current_parts - common) + (#candidate_parts - common)
		distance_cache[path] = distance
		return distance
	end

	local sorter = require("telescope").extensions.fzf.native_fzf_sorter({
		case_mode = "smart_case",
		fuzzy = true,
	})
	local fzf_score = sorter.scoring_function

	sorter.scoring_function = function(self, prompt, line, ...)
		local score = fzf_score(self, prompt, line, ...)
		if score < 0 then
			return score
		end

		local distance = math.min(directory_distance(line), 20)
		return score * (1 + distance * 0.04)
	end

	telescope.find_files({ sorter = sorter })
end

vim.keymap.set("n", "<leader>sf", find_files_near_current_buffer, { desc = "[S]earch [F]iles" })
vim.keymap.set("n", "<leader>sh", telescope.help_tags, { desc = "[S]earch [H]elp" })
vim.keymap.set("n", "<leader>sg", telescope.live_grep, { desc = "[S]earch [G]rep" })
vim.keymap.set("n", "<leader>sp", telescope.builtin, { desc = "[S]earch [P]ickers" })
vim.keymap.set("n", "<leader>/", telescope.lsp_document_symbols, { desc = "Search symbols in current file" })
vim.keymap.set("n", "<leader>sd", function()
	telescope.find_files({ cwd = vim.fn.expand("%:p:h") })
end, { desc = "[S]earch [D]irectory of current file" })

--  ------------------------------------------------------------------------
--  Autocommands
--  ------------------------------------------------------------------------
local augroup = vim.api.nvim_create_augroup
local autocmd = vim.api.nvim_create_autocmd

-- Highlight yanked selection
local yank_group = augroup("HighlightYank", {})
autocmd("TextYankPost", {
	group = yank_group,
	pattern = "*",
	callback = function()
		vim.highlight.on_yank({
			higroup = "IncSearch",
			timeout = 70,
		})
	end,
})

local make_group = augroup("MakeQuickfix", {})

-- Open quickfix after :make when there are entries
autocmd("QuickFixCmdPost", {
	group = make_group,
	pattern = "make",
	callback = function()
		vim.cmd.cwindow()
	end,
})
