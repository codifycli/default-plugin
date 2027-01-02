import type { Resource } from '@codifycli/plugin-core';
import { AndroidCliResource } from './resources/android/android-cli/android-cli.js';
import { AptResource } from './resources/apt/apt.js';
import { AsdfResource } from './resources/asdf/asdf.js';
import { AsdfInstallResource } from './resources/asdf/asdf-install/asdf-install.js';
import { AsdfPluginResource } from './resources/asdf/asdf-plugin/asdf-plugin.js';
import { AurResource } from './resources/aur/aur.js';
import { AwsCliResource } from './resources/aws-cli/cli/aws-cli.js';
import { AwsProfileResource } from './resources/aws-cli/profile/aws-profile.js';
import { Ec2InstanceResource } from './resources/aws-cli/ec2-instance/ec2-instance.js';
import { CmakeResource } from './resources/cpp/cmake/cmake.js';
import { ConanResource } from './resources/cpp/conan/conan.js';
import { GccResource } from './resources/cpp/gcc/gcc.js';
import { LlvmResource } from './resources/cpp/llvm/llvm.js';
import { VcpkgResource } from './resources/cpp/vcpkg/vcpkg.js';
import { CurlResource } from './resources/curl/curl.js';
import { DnfResource } from './resources/dnf/dnf.js';
import { GoResource } from './resources/go/go/go.js';
import { GoenvResource } from './resources/go/goenv/goenv.js';
import { DockerResource } from './resources/docker/docker.js';
import { DockerContainerResource } from './resources/docker/docker-container/docker-container.js';
import { EnvFileResource } from './resources/file/env-file/env-file-resource.js';
import { EnvFilesResource } from './resources/file/env-file/env-files/env-files-resource.js';
import { FileResource } from './resources/file/file.js';
import { RemoteFileResource } from './resources/file/remote-file/remote-file.js';
import { GithubCliResource } from './resources/github-cli/github-cli.js';
import { GithubCliAuthResource } from './resources/github-cli/github-cli-auth/github-cli-auth.js';
import { OpenWebuiResource } from './resources/open-webui/open-webui.js';
import { HuggingfaceCliResource } from './resources/huggingface-cli/huggingface-cli.js';
import { HuggingfaceCliAuthResource } from './resources/huggingface-cli/huggingface-cli-auth/huggingface-cli-auth.js';
import { GithubCliAliasResource } from './resources/github-cli/github-cli-alias/github-cli-alias.js';
import { GithubCliSshKeyResource } from './resources/github-cli/github-cli-ssh-key/github-cli-ssh-key.js';
import { GithubPagesResource } from './resources/github-cli/github-pages/github-pages.js';
import { GitResource } from './resources/git/git/git-resource.js';
import { GitLfsResource } from './resources/git/lfs/git-lfs.js';
import { GitRepositoriesResource } from './resources/git/repositories/git-repositories.js';
import { GitRepositoryResource } from './resources/git/repository/git-repository.js';
import { WaitGithubSshKey } from './resources/git/wait-github-ssh-key/wait-github-ssh-key.js';
import { HomebrewResource } from './resources/homebrew/homebrew.js';
import { JavaResource } from './resources/java/java/java.js';
import { JenvResource } from './resources/java/jenv/jenv.js';
import { Npm } from './resources/javascript/npm/npm.js';
import { NpmLoginResource } from './resources/javascript/npm/npm-login/npm-login.js';
import { FnmResource } from './resources/javascript/fast-node-manager/fast-node-manager.js';
import { NodeResource } from './resources/javascript/node/node.js';
import { LuaResource } from './resources/lua/lua/lua.js';
import { ZigResource } from './resources/zig/zig/zig.js';
import { ErlangResource } from './resources/erlang/erlang/erlang.js';
import { ElixirResource } from './resources/elixir/elixir/elixir.js';
import { GleamResource } from './resources/gleam/gleam/gleam.js';
import { KotlinResource } from './resources/kotlin/kotlin/kotlin.js';
import { ScalaResource } from './resources/scala/scala/scala.js';
import { ClojureResource } from './resources/clojure/clojure/clojure.js';
import { GroovyResource } from './resources/groovy/groovy/groovy.js';
import { DartResource } from './resources/dart/dart/dart.js';
import { FlutterResource } from './resources/flutter/flutter/flutter.js';
import { JuliaResource } from './resources/julia/julia/julia.js';
import { HaskellResource } from './resources/haskell/haskell/haskell.js';
import { PerlResource } from './resources/perl/perl/perl.js';
import { CrystalResource } from './resources/crystal/crystal/crystal.js';
import { NimResource } from './resources/nim/nim/nim.js';
import { PythonResource } from './resources/python/python/python.js';
import { CppResource } from './resources/cpp/cpp/cpp.js';
import { NvmResource } from './resources/javascript/nvm/nvm.js';
import { Pnpm } from './resources/javascript/pnpm/pnpm.js';
import { YarnResource } from './resources/javascript/yarn/yarn.js';
import { FishResource } from './resources/fish/fish.js';
import { BunResource } from './resources/javascript/bun/bun.js';
import { DenoResource } from './resources/javascript/deno/deno.js';
import { MkcertResource } from './resources/mkcert/mkcert.js';
import { MacosSettingsResource } from './resources/macos/macos-settings/macos-settings-resource.js';
import { GnomeSettingsResource } from './resources/gnome/gnome-settings/gnome-settings-resource.js';
import { ModifierKeysResource } from './resources/modifier-keys/modifier-keys-resource.js';
import { MacportsResource } from './resources/macports/macports.js';
import { ClaudeCodeResource } from './resources/claude-code/claude-code.js';
import { OpenClawResource } from './resources/openclaw/openclaw.js';
import { HermesAgentResource } from './resources/hermes-agent/hermes-agent.js';
import { OpenCodeResource } from './resources/opencode/opencode.js';
import { LmStudioResource } from './resources/lm-studio/lm-studio.js';
import { ClaudeCodeProjectResource } from './resources/claude-code/claude-code-project/claude-code-project.js';
import { CodexResource } from './resources/codex/codex.js';
import { CodexProjectResource } from './resources/codex/codex-project/codex-project.js';
import { CodexAppResource } from './resources/codex/codex-app/codex-app.js';
import { OllamaResource } from './resources/ollama/ollama.js';
import { PacmanResource } from './resources/pacman/pacman.js';
import { PgcliResource } from './resources/postgres/pgcli/pgcli.js';
import { PostgresResource } from './resources/postgres/postgres.js';
import { MysqlResource } from './resources/mysql/mysql.js';
import { MariadbResource } from './resources/mariadb/mariadb.js';
import { RedisResource } from './resources/redis/redis.js';
import { MongoDbResource } from './resources/mongodb/mongodb.js';
import { Iterm2Resource } from './resources/iterm2/iterm2.js';
import { KittyResource } from './resources/kitty/kitty.js';
import { GhosttyResource } from './resources/ghostty/ghostty.js';
import { AntigravityCliResource } from './resources/antigravity-cli/antigravity-cli.js';
import { RectangleResource } from './resources/rectangle/rectangle.js';
import { UnzipResource } from './resources/unzip/unzip.js';
import { ValkeyResource } from './resources/valkey/valkey.js';
import { Pip } from './resources/python/pip/pip.js';
import { PipSync } from './resources/python/pip-sync/pip-sync.js';
import { PyenvResource } from './resources/python/pyenv/pyenv.js';
import { UvResource } from './resources/python/uv/uv.js';
import { PipxResource } from './resources/python/pipx/pipx.js';
import { PoetryResource } from './resources/python/poetry/poetry.js';
import { CondaResource } from './resources/python/conda/conda.js';
import { MiseResource } from './resources/mise/mise.js';
import { MiseInstallResource } from './resources/mise/mise-install/mise-install.js';
import { MiseToolResource } from './resources/mise/mise-tool/mise-tool.js';
import { VenvProject } from './resources/python/venv/venv-project.js';
import { Virtualenv } from './resources/python/virtualenv/virtualenv.js';
import { VirtualenvProject } from './resources/python/virtualenv/virtualenv-project/virtualenv-project.js';
import { RbenvResource } from './resources/ruby/rbenv/rbenv.js';
import { RubyResource } from './resources/ruby/ruby/ruby.js';
import { RustResource } from './resources/rust/rust-resource.js';
import { CloudflareWorkerResource } from './resources/cloudflare/cloudflare-worker/cloudflare-worker.js';
import { WranglerResource } from './resources/cloudflare/wrangler.js';
import { WranglerAuthResource } from './resources/cloudflare/wrangler-auth/wrangler-auth.js';
import { VercelResource } from './resources/vercel/vercel.js';
import { VercelAuthResource } from './resources/vercel/vercel-auth/vercel-auth.js';
import { VercelProjectResource } from './resources/vercel/vercel-project/vercel-project.js';
import { NetlifyResource } from './resources/netlify/netlify.js';
import { NetlifyAuthResource } from './resources/netlify/netlify-auth/netlify-auth.js';
import { NetlifySiteResource } from './resources/netlify/netlify-site/netlify-site.js';
import { KubectlResource } from './resources/kubernetes/kubectl/kubectl.js';
import { MinikubeResource } from './resources/kubernetes/minikube/minikube.js';
import { HelmResource } from './resources/kubernetes/helm/helm.js';
import { AzureCliResource } from './resources/azure-cli/azure-cli.js';
import { NerdFontsResource } from './resources/nerd-fonts/nerd-fonts.js';
import { StarshipResource } from './resources/starship/starship.js';
import { DotnetResource } from './resources/dotnet/dotnet.js';
import { TmuxResource } from './resources/tmux/tmux.js';
import { FzfResource } from './resources/fzf/fzf.js';
import { ZoxideResource } from './resources/zoxide/zoxide.js';
import { AtuinResource } from './resources/atuin/atuin.js';
import { LazygitResource } from './resources/lazygit/lazygit.js';
import { ChezmoiResource } from './resources/chezmoi/chezmoi.js';
import { OnePasswordCliResource } from './resources/onepassword-cli/onepassword-cli.js';
import { SdkmanResource } from './resources/sdkman/sdkman.js';
import { NeovimResource } from './resources/neovim/neovim.js';
import { ActionResource } from './resources/scripting/action.js';
import { WaitForUserResource } from './resources/scripting/wait-for-user/wait-for-user.js';
import { AliasResource } from './resources/shell/alias/alias-resource.js';
import { AliasesResource } from './resources/shell/aliases/aliases-resource.js';
import { EnvVarResource } from './resources/shell/env-var/env-var-resource.js';
import { EnvVarsResource } from './resources/shell/env-vars/env-vars-resource.js';
import { OhMyZshResource } from './resources/shell/oh-my-zsh/oh-my-zsh.js';
import { PathResource } from './resources/shell/path/path-resource.js';
import { ShellTweaksResource } from './resources/shell/shell-tweaks/shell-tweaks-resource.js';
import { SymlinkResource } from './resources/shell/symlink/symlink-resource.js';
import { SymlinksResource } from './resources/shell/symlinks/symlinks-resource.js';
import { FlatpakResource } from './resources/flatpak/flatpak.js';
import { SnapResource } from './resources/snap/snap.js';
import { WingetResource } from './resources/winget/winget.js';
import { WslResource } from './resources/wsl/wsl.js';
import { WslConfResource } from './resources/wsl/wsl-conf/wsl-conf.js';
import { WslConfigResource } from './resources/wsl/wsl-config/wsl-config.js';
import { ChocolateyResource } from './resources/chocolatey/chocolatey.js';
import { ScoopResource } from './resources/scoop/scoop.js';
import { WindowsFeaturesResource } from './resources/windows-features/windows-features.js';
import { WindowsSettingsResource } from './resources/windows-settings/windows-settings.js';
import { WindowsTerminalResource } from './resources/windows-terminal/windows-terminal.js';
import { BraveBrowserResource } from './resources/browsers/brave-browser/brave-browser.js';
import { FirefoxResource } from './resources/browsers/firefox/firefox.js';
import { GoogleChromeResource } from './resources/browsers/google-chrome/google-chrome.js';
import { SlackResource } from './resources/work-apps/slack/slack.js';
import { ZoomResource } from './resources/work-apps/zoom/zoom.js';
import { ObsidianResource } from './resources/obsidian/obsidian.js';
import { DbeaverResource } from './resources/dbeaver/dbeaver.js';
import { MicrosoftEdgeResource } from './resources/browsers/microsoft-edge/microsoft-edge.js';
import { VivaldiResource } from './resources/browsers/vivaldi/vivaldi.js';
import { SublimeTextResource } from './resources/sublime-text/sublime-text.js';
import { SyncthingResource } from './resources/syncthing/syncthing.js';
import { SyncthingDeviceResource } from './resources/syncthing/syncthing-device/syncthing-device.js';
import { SyncthingFolderResource } from './resources/syncthing/syncthing-folder/syncthing-folder.js';
import { SshAddResource } from './resources/ssh/ssh-add/ssh-add.js';
import { SshConfigFileResource } from './resources/ssh/ssh-config/ssh-config.js';
import { SshKeyResource } from './resources/ssh/ssh-key.js';
import { TartResource } from './resources/tart/tart.js';
import { TartVmResource } from './resources/tart/tart-vm/tart-vm.js';
import { UtmResource } from './resources/utm/utm.js';
import { UtmVmResource } from './resources/utm/utm-vm/utm-vm.js';
import { LibvirtResource } from './resources/libvirt/libvirt.js';
import { LibvirtVmResource } from './resources/libvirt/libvirt-vm/libvirt-vm.js';
import { VirtualBoxResource } from './resources/virtualbox/virtualbox.js';
import { VirtualBoxVmResource } from './resources/virtualbox/virtualbox-vm/virtualbox-vm.js';
import { TerraformResource } from './resources/terraform/terraform.js';
import { DirenvResource } from './resources/direnv/direnv.js';
import { NixResource } from './resources/nix/nix.js';
import { PreCommitResource } from './resources/pre-commit/pre-commit.js';
import { PodmanResource } from './resources/podman/podman.js';
import { PulumiResource } from './resources/pulumi/pulumi.js';
import { SupabaseResource } from './resources/supabase/supabase.js';
import { FlyctlResource } from './resources/flyctl/flyctl.js';
import { GcloudResource } from './resources/gcloud/gcloud.js';
import { PhpResource } from './resources/php/php.js';
import { NgrokResource } from './resources/ngrok/ngrok.js';
import { TailscaleResource } from './resources/tailscale/tailscale.js';
import { CursorResource } from './resources/cursor/cursor.js';
import { ZedResource } from './resources/zed/zed.js';
import { VscodeResource } from './resources/vscode/vscode.js';
import { VscodeExtensionsResource } from './resources/vscode/vscode-extensions/vscode-extensions.js';
import { WebStormResource } from './resources/webstorm/webstorm.js';
import { IosSimulatorResource } from './resources/ios/ios-simulator/ios-simulator.js';
import { AndroidAppResource } from './resources/android/android-app/android-app.js';
import { FlutterAppResource } from './resources/flutter-app/flutter-app.js';
import { IosAppResource } from './resources/ios/ios-app/ios-app.js';
import { AppStoreConnectApiKeyResource } from './resources/app-store-connect/app-store-connect-api-key/app-store-connect-api-key.js';
import { AppStoreConnectAppResource } from './resources/app-store-connect/app-store-connect-app/app-store-connect-app.js';
import { FastlaneResource } from './resources/fastlane/fastlane.js';
import { FastlaneLaneResource } from './resources/fastlane/fastlane-lane/fastlane-lane.js';
import { FastlaneProjectResource } from './resources/fastlane/fastlane-project/fastlane-project.js';
import { FirebaseAppResource } from './resources/firebase/firebase-app/firebase-app.js';
import { FirebaseAuthResource } from './resources/firebase/firebase-auth/firebase-auth.js';
import { FirebaseCliResource } from './resources/firebase/firebase-cli.js';
import { DeveloperIdCertificateResource } from './resources/apple-notarization/developer-id-certificate/developer-id-certificate.js';
import { NotarytoolProfileResource } from './resources/apple-notarization/notarytool-profile/notarytool-profile.js';
import { XcodeToolsResource } from './resources/xcode-tools/xcode-tools.js';
import { XcodesResource } from './resources/xcodes/xcodes-resource.js';
import { YumResource } from './resources/yum/yum.js';
import { PyCharmResource } from './resources/jetbrains/pycharm/pycharm.js';
import { ClionResource } from './resources/jetbrains/clion/clion.js';
import { IntellijIdeaResource } from './resources/jetbrains/intellij-idea/intellij-idea.js';
import { RustRoverResource } from './resources/jetbrains/rustrover/rustrover.js';
import { PhpStormResource } from './resources/jetbrains/phpstorm/phpstorm.js';
import { GoLandResource } from './resources/jetbrains/goland/goland.js';
import { RiderResource } from './resources/jetbrains/rider/rider.js';
import { RubyMineResource } from './resources/jetbrains/rubymine/rubymine.js';
import { ProjectInstallResource } from './resources/project-install/project-install.js';
import { WebAppResource } from './resources/web-app/web-app.js';
import { ProjectInstallsResource } from './resources/project-install/project-installs/project-installs.js';
import {AndroidStudioResource} from "./resources/android/android-studios/android-studio.js";

/** Every resource of the plugin. Used by src/index.ts and by the unit tests that read the settings. */
export function createResources(): Resource<any>[] {
  return [
    new GitResource(),
    new XcodeToolsResource(),
    new CurlResource(),
    new UnzipResource(),
    new DeveloperIdCertificateResource(),
    new AppStoreConnectApiKeyResource(),
    new AppStoreConnectAppResource(),
    new FastlaneResource(),
    new FastlaneProjectResource(),
    new FastlaneLaneResource(),
    new FirebaseCliResource(),
    new FirebaseAuthResource(),
    new FirebaseAppResource(),
    new IosAppResource(),
    new AndroidAppResource(),
    new FlutterAppResource(),
    new NotarytoolProfileResource(),
    new IosSimulatorResource(),
    new XcodesResource(),
    new PathResource(),
    new OhMyZshResource(),
    new AliasResource(),
    new AliasesResource(),
    new EnvVarResource(),
    new EnvVarsResource(),
    new SymlinkResource(),
    new SymlinksResource(),
    new ShellTweaksResource(),
    new HomebrewResource(),
    new PyenvResource(),
    new UvResource(),
    new PipxResource(),
    new PoetryResource(),
    new CondaResource(),
    new GitLfsResource(),
    new AwsCliResource(),
    new AwsProfileResource(),
    new Ec2InstanceResource(),
    new TerraformResource(),
    new DirenvResource(),
    new NixResource(),
    new PreCommitResource(),
    new PodmanResource(),
    new PulumiResource(),
    new SupabaseResource(),
    new FlyctlResource(),
    new GcloudResource(),
    new AzureCliResource(),
    new PhpResource(),
    new TailscaleResource(),
    new NgrokResource(),
    new NvmResource(),
    new NodeResource(),
    new PythonResource(),
    new RubyResource(),
    new GoResource(),
    new CppResource(),
    new LuaResource(),
    new ZigResource(),
    new ErlangResource(),
    new ElixirResource(),
    new GleamResource(),
    new KotlinResource(),
    new ScalaResource(),
    new ClojureResource(),
    new GroovyResource(),
    new DartResource(),
    new FlutterResource(),
    new JuliaResource(),
    new HaskellResource(),
    new PerlResource(),
    new CrystalResource(),
    new NimResource(),
    new FnmResource(),
    new JenvResource(),
    new JavaResource(),
    new GoenvResource(),
    new PgcliResource(),
    new PostgresResource(),
    new MysqlResource(),
    new MariadbResource(),
    new RedisResource(),
    new MongoDbResource(),
    new Iterm2Resource(),
    new KittyResource(),
    new GhosttyResource(),
    new RectangleResource(),
    new ValkeyResource(),
    new CursorResource(),
    new ZedResource(),
    new VscodeResource(),
    new SublimeTextResource(),
    new GoogleChromeResource(),
    new SlackResource(),
    new ZoomResource(),
    new ObsidianResource(),
    new DbeaverResource(),
    new FirefoxResource(),
    new BraveBrowserResource(),
    new MicrosoftEdgeResource(),
    new VivaldiResource(),
    new VscodeExtensionsResource(),
    new WebStormResource(),
    new PyCharmResource(),
    new ClionResource(),
    new IntellijIdeaResource(),
    new RustRoverResource(),
    new PhpStormResource(),
    new GoLandResource(),
    new RiderResource(),
    new RubyMineResource(),
    new GitRepositoryResource(),
    new GitRepositoriesResource(),
    new AndroidStudioResource(),
    new AndroidCliResource(),
    new AsdfResource(),
    new AsdfPluginResource(),
    new AsdfInstallResource(),
    new MiseResource(),
    new MiseToolResource(),
    new MiseInstallResource(),
    new SshKeyResource(),
    new SshConfigFileResource(),
    new SshAddResource(),
    new ActionResource(),
    new WaitForUserResource(),
    new FileResource(),
    new RemoteFileResource(),
    new EnvFileResource(),
    new EnvFilesResource(),
    new Virtualenv(),
    new VirtualenvProject(),
    new Pnpm(),
    new YarnResource(),
    new BunResource(),
    new DenoResource(),
    new MkcertResource(),
    new WaitGithubSshKey(),
    new VenvProject(),
    new Pip(),
    new PipSync(),
    new MacportsResource(),
    new MacosSettingsResource(),
    new GnomeSettingsResource(),
    new ModifierKeysResource(),
    new Npm(),
    new NpmLoginResource(),
    new DockerResource(),
    new DockerContainerResource(),
    new AptResource(),
    new YumResource(),
    new DnfResource(),
    new PacmanResource(),
    new AurResource(),
    new FlatpakResource(),
    new SnapResource(),
    new WingetResource(),
    new WslResource(),
    new WslConfigResource(),
    new WslConfResource(),
    new ChocolateyResource(),
    new ScoopResource(),
    new WindowsSettingsResource(),
    new WindowsFeaturesResource(),
    new WindowsTerminalResource(),
    new TartResource(),
    new TartVmResource(),
    new UtmResource(),
    new UtmVmResource(),
    new LibvirtResource(),
    new LibvirtVmResource(),
    new VirtualBoxResource(),
    new VirtualBoxVmResource(),
    new ClaudeCodeResource(),
    new ClaudeCodeProjectResource(),
    new CodexResource(),
    new CodexProjectResource(),
    new CodexAppResource(),
    new HuggingfaceCliResource(),
    new HuggingfaceCliAuthResource(),
    new OllamaResource(),
    new OpenWebuiResource(),
    new SyncthingResource(),
    new SyncthingDeviceResource(),
    new SyncthingFolderResource(),
    new RbenvResource(),
    new OpenClawResource(),
    new HermesAgentResource(),
    new OpenCodeResource(),
    new AntigravityCliResource(),
    new LmStudioResource(),
    new RustResource(),
    new GccResource(),
    new LlvmResource(),
    new CmakeResource(),
    new VcpkgResource(),
    new ConanResource(),
    new GithubCliResource(),
    new GithubCliAuthResource(),
    new GithubCliAliasResource(),
    new GithubCliSshKeyResource(),
    new GithubPagesResource(),
    new ProjectInstallResource(),
    new WebAppResource(),
    new ProjectInstallsResource(),
    new WranglerResource(),
    new WranglerAuthResource(),
    new CloudflareWorkerResource(),
    new VercelResource(),
    new VercelAuthResource(),
    new VercelProjectResource(),
    new NetlifyResource(),
    new NetlifyAuthResource(),
    new NetlifySiteResource(),
    new NerdFontsResource(),
    new StarshipResource(),
    new FzfResource(),
    new ZoxideResource(),
    new FishResource(),
    new AtuinResource(),
    new LazygitResource(),
    new ChezmoiResource(),
    new OnePasswordCliResource(),
    new SdkmanResource(),
    new DotnetResource(),
    new TmuxResource(),
    new NeovimResource(),
    new KubectlResource(),
    new MinikubeResource(),
    new HelmResource(),
  ];
}
