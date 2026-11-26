local M = {}

---@param name string Mason package name
---@param version? string Exact package version to install. Reinstalls the package when a different version is present.
M.install = function(name, version)
	vim.schedule(function()
		local registry = require("mason-registry")
		local pkg = registry.get_package(name)
		local install_opts = version and { version = version } or nil
		if pkg:is_installing() then
			return
		end

		if not registry.is_installed(name) then
			pkg:install(install_opts)
			return
		end

		if version and pkg:get_installed_version() ~= version then
			pkg:install(install_opts)
		end
	end)
end

return M
