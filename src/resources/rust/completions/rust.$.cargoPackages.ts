import { byPopularity } from '../../../utils/completions.js';

// Only crates that install a command: crates.io ranks libraries first
export default byPopularity([
  'ripgrep', 'bat', 'fd-find', 'eza', 'cargo-edit', 'cargo-watch', 'cargo-nextest', 'cargo-binstall', 'cargo-update',
  'cargo-audit', 'cargo-deny', 'cargo-expand', 'cargo-llvm-cov', 'cargo-tarpaulin', 'cargo-make', 'cargo-generate',
  'cargo-release', 'cargo-machete', 'cargo-udeps', 'cargo-outdated', 'cargo-hack', 'cargo-deb', 'cargo-bloat',
  'cargo-chef', 'cargo-ndk', 'cargo-lambda', 'cargo-leptos', 'cargo-dist', 'cargo-insta', 'cargo-fuzz',
  'cargo-flamegraph', 'flamegraph', 'just', 'bacon', 'sccache', 'starship', 'zoxide', 'du-dust', 'procs', 'bottom',
  'tokei', 'hyperfine', 'git-delta', 'gitui', 'sd', 'xh', 'zellij', 'nu', 'trunk', 'wasm-pack', 'wasm-bindgen-cli',
  'wasm-tools', 'tauri-cli', 'dioxus-cli', 'create-tauri-app', 'sqlx-cli', 'diesel_cli', 'sea-orm-cli', 'mdbook',
  'taplo-cli', 'typos-cli', 'jj-cli', 'atuin', 'broot', 'navi', 'tealdeer', 'ouch', 'oxipng', 'probe-rs-tools',
  'espflash', 'cross', 'miniserve', 'watchexec-cli', 'maturin', 'git-cliff', 'difftastic', 'ast-grep', 'uv',
  'yazi-fm', 'yazi-cli', 'helix-term', 'alacritty', 'topgrade', 'mise', 'fnm', 'pueue', 'rust-script', 'evcxr_repl',
  'samply', 'stylua', 'selene',
]);
