require("user.types")

---@type Language
local M = {}

M.lsps = {
	{
		mason_name = "zls",
		lsp_name = "zls",
		config = {
			root_markers = { "build.zig", "build.zig.zon", ".git" },
		},
	},
}

M.filetypes = { "zig", "zon" }
M.treesitter_parsers = { "zig" }

M.formatters = {
	{
		name = "zigfmt",
		options = {
			command = "zig",
			args = { "fmt", "--stdin" },
			stdin = true,
		},
	},
}

--  ------------------------------------------------------------------------
--  Helpers
--  ------------------------------------------------------------------------
local function root(bufnr)
	return vim.fs.root(bufnr or 0, { "build.zig", "build.zig.zon" })
end

local function bin_dir()
	return (root() or vim.uv.cwd()) .. "/zig-out/bin"
end

local function list_executables()
	local dir = bin_dir()
	local exes = {}

	local handle = vim.uv.fs_scandir(dir)
	if not handle then
		return exes
	end

	while true do
		local name, type = vim.uv.fs_scandir_next(handle)
		if not name then
			break
		end

		if type == "file" and not name:match("%.pdb$") then
			local full_path = dir .. "/" .. name
			if vim.fn.executable(full_path) == 1 then
				table.insert(exes, full_path)
			end
		end
	end

	return exes
end

local function pick_executable(cb)
	local exes = list_executables()

	if #exes == 0 then
		vim.notify("No executables found. Run :ZigBuild first.", vim.log.levels.ERROR)
		return
	end

	if #exes == 1 then
		cb(exes[1])
		return
	end

	vim.ui.select(exes, { prompt = "Select executable" }, cb)
end

local function zig_build(target, cb)
	vim.notify("Building Zig project…")

	local cmd = { "zig", "build" }
	if target then
		table.insert(cmd, target)
	end

	vim.system(cmd, { cwd = root() or vim.uv.cwd(), text = true }, function(obj)
		vim.schedule(function()
			if obj.code == 0 then
				vim.notify("Build succeeded")
				if cb then
					cb(true)
				end
			else
				local error_msg = "Build failed"
				if obj.stderr and obj.stderr ~= "" then
					error_msg = error_msg .. ":\n" .. obj.stderr
				end
				vim.notify(error_msg, vim.log.levels.ERROR)
				if cb then
					cb(false)
				end
			end
		end)
	end)
end

local input_args = vim.schedule_wrap(function()
	local s = vim.fn.input("Arguments: ")
	return s == "" and {} or vim.split(s, " ")
end)

local zig_errorformat = table.concat({
	"%E%f:%l:%c: %t%*[^:]: %m",
	"%C%m",
	"    %m: %f:%l:%c",
	"%-G%.%#",
}, ",")

M.setup = function()
	local mason_utils = require("user.mason")
	mason_utils.install("codelldb")

	vim.api.nvim_create_autocmd("FileType", {
		pattern = { "zig", "zon" },
		callback = function()
			vim.opt_local.errorformat = zig_errorformat
		end,
	})

	local dap = require("dap")

	-- Apple's LLDB embeds Python 3.9, so use the Zig 0.13-compatible formatters.
	local zig_lldb_printers = vim.fn.expand("~/dotfiles/configs/lldb/lldb_pretty_printers.py")
	dap.adapters.lldb = {
		type = "executable",
		command = "/Library/Developer/CommandLineTools/usr/bin/lldb-dap",
	}

	-- Zig debug configurations
	dap.configurations.zig = {
		-- Build → pick exe → debug
		{
			name = "Build & Launch",
			type = "lldb",
			request = "launch",
			preRunCommands = {
				"command script import " .. zig_lldb_printers,
				"type category enable zig",
				"type category enable zig.std",
			},
			program = function()
				local co = coroutine.running()
				local result

				zig_build(nil, function(ok)
					if ok then
						pick_executable(function(path)
							result = path
							coroutine.resume(co)
						end)
					else
						coroutine.resume(co)
					end
				end)

				coroutine.yield()
				return result
			end,
			cwd = "${workspaceFolder}",
			args = input_args,
		},

		-- Launch existing executable
		{
			name = "Launch (no build)",
			type = "lldb",
			request = "launch",
			preRunCommands = {
				"command script import " .. zig_lldb_printers,
				"type category enable zig",
				"type category enable zig.std",
			},
			program = function()
				local co = coroutine.running()
				local result

				pick_executable(function(path)
					result = path
					coroutine.resume(co)
				end)

				coroutine.yield()
				return result
			end,
			cwd = "${workspaceFolder}",
			args = input_args,
		},

		-- Build & debug tests
		{
			name = "Build & Test",
			type = "lldb",
			request = "launch",
			preRunCommands = {
				"command script import " .. zig_lldb_printers,
				"type category enable zig",
				"type category enable zig.std",
			},
			program = function()
				local co = coroutine.running()
				local result

				zig_build("test", function(ok)
					if ok then
						result = bin_dir() .. "/test"
					end
					coroutine.resume(co)
				end)

				coroutine.yield()
				return result
			end,
			cwd = "${workspaceFolder}",
		},

		-- Attach to PID
		{
			name = "Attach to Process",
			type = "lldb",
			request = "attach",
			initCommands = {
				"command script import " .. zig_lldb_printers,
				"type category enable zig",
				"type category enable zig.std",
			},
			pid = require("dap.utils").pick_process,
			cwd = "${workspaceFolder}",
		},
	}
end

return M
