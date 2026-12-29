import loadRbenvRubyVersions from '../../rbenv/completions/rbenv.$.rubyVersions.js'

export default async function loadRubyVersions(): Promise<string[]> {
  // The keyword the ruby resource understands, then CRuby releases (ruby-build also lists jruby, truffleruby...)
  const releases = (await loadRbenvRubyVersions()).filter((v) => /^\d+\.\d+(\.\d+)?$/.test(v))
  return ['latest', ...releases]
}
