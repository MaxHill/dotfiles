# Load settings changed through qutebrowser's UI, then apply this key binding.
config.load_autoconfig()

# 1Password CLI integration. Unlock 1Password, then use this on a login page
# to choose a matching item and copy its password to the clipboard.
config.bind('<Ctrl-Shift-P>', 'spawn --userscript qute-1password')
