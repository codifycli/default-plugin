import { describeResources } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { ClojureResource, CLOJURE } from '../resources/clojure/clojure/clojure.js';
import { CRYSTAL } from '../resources/crystal/crystal/crystal.js';
import { DART } from '../resources/dart/dart/dart.js';
import { ELIXIR, ElixirResource } from '../resources/elixir/elixir/elixir.js';
import { ERLANG } from '../resources/erlang/erlang/erlang.js';
import { FLUTTER } from '../resources/flutter/flutter/flutter.js';
import { GLEAM } from '../resources/gleam/gleam/gleam.js';
import { GROOVY } from '../resources/groovy/groovy/groovy.js';
import { HASKELL, HaskellResource } from '../resources/haskell/haskell/haskell.js';
import { JULIA } from '../resources/julia/julia/julia.js';
import { KOTLIN } from '../resources/kotlin/kotlin/kotlin.js';
import { LUA, LuaResource } from '../resources/lua/lua/lua.js';
import { NIM } from '../resources/nim/nim/nim.js';
import { PERL } from '../resources/perl/perl/perl.js';
import { SCALA } from '../resources/scala/scala/scala.js';
import { ZIG } from '../resources/zig/zig/zig.js';
import { miseLanguageSchema } from './mise-language.js';

describe('mise languages', () => {
  it('reads each language\'s version output', () => {
    const cases: Array<[typeof LUA, string, string]> = [
      [LUA, 'Lua 5.4.6  Copyright (C) 1994-2023 Lua.org, PUC-Rio', '5.4.6'],
      [ZIG, '0.13.0', '0.13.0'],
      [ERLANG, '27.1.2', '27.1.2'],
      [ELIXIR, 'Erlang/OTP 27 [erts-15.1.2] [source] [64-bit]\n\nElixir 1.17.3 (compiled with Erlang/OTP 27)', '1.17.3'],
      [GLEAM, 'gleam 1.5.1', '1.5.1'],
      [KOTLIN, 'Kotlin version 2.0.21-release-482 (JRE 21.0.5+11-LTS)', '2.0.21'],
      [SCALA, 'Scala code runner version: 1.4.3\nScala version (default): 3.5.2', '3.5.2'],
      [SCALA, 'Scala code runner version 2.13.15 -- Copyright 2002-2024, LAMP/EPFL and Lightbend, Inc.', '2.13.15'],
      [CLOJURE, 'Clojure CLI version 1.12.0.1479', '1.12.0.1479'],
      [GROOVY, 'Groovy Version: 4.0.23 JVM: 21.0.5 Vendor: Eclipse Adoptium OS: Linux', '4.0.23'],
      [DART, 'Dart SDK version: 3.5.4 (stable) (Wed Oct 16 16:18:51 2024 +0000) on "macos_arm64"', '3.5.4'],
      [FLUTTER, 'Flutter 3.24.3 • channel stable • https://github.com/flutter/flutter.git', '3.24.3'],
      [JULIA, 'julia version 1.11.1', '1.11.1'],
      [HASKELL, '9.10.1', '9.10.1'],
      [PERL, 'v5.38.2', '5.38.2'],
      [CRYSTAL, 'Crystal 1.14.0 [dacd97bcc] (2024-10-09)\n\nLLVM: 18.1.6', '1.14.0'],
      [NIM, 'Nim Compiler Version 2.2.0 [Linux: amd64]', '2.2.0'],
    ];

    for (const [language, output, version] of cases) {
      expect(language.parseVersion(output), language.id).toBe(version);
    }

    expect(LUA.parseVersion('bash: lua: command not found')).toBeNull();
  });

  it('installs with mise, writing "current" as latest, and refuses ranges', () => {
    const [mise] = new LuaResource().runtimeProviders();
    expect(mise).toMatchObject({ type: 'mise-tool', versions: 'versions', parameters: { tool: 'lua' } });
    expect(mise.version!({})).toBe('latest');
    expect(mise.version!({ version: '5.4' })).toBe('5.4');
    expect(new HaskellResource().runtimeProviders()[0].parameters).toEqual({ tool: 'ghc' });

    const schema = miseLanguageSchema(LUA);
    expect(['5.4', 'current', 'latest'].map((version) => schema.safeParse({ version }).success)).toEqual([true, true, true]);
    expect(['>=5.4', 'lts'].map((version) => schema.safeParse({ version }).success)).toEqual([false, false]);
  });

  it('requires the runtime a language runs on', () => {
    const described = describeResources('default', [new ElixirResource(), new ClojureResource(), new LuaResource()]);
    expect(described.map(({ definition }) => [definition.type, definition.virtual, definition.requires])).toEqual([
      ['elixir', true, ['erlang']],
      ['clojure', true, ['java']],
      ['lua', true, []],
    ]);
  });
});
