import { describeResources } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { JavaResource, parseJavaDistribution, parseJavaVersion } from './java.js';

const TEMURIN = `openjdk version "21.0.5" 2024-10-15 LTS
OpenJDK Runtime Environment Temurin-21.0.5+11 (build 21.0.5+11-LTS)
OpenJDK 64-Bit Server VM Temurin-21.0.5+11 (build 21.0.5+11-LTS, mixed mode)`;

const CORRETTO_8 = `openjdk version "1.8.0_392"
OpenJDK Runtime Environment Corretto-8.392.08.1 (build 1.8.0_392-b08)
OpenJDK 64-Bit Server VM Corretto-8.392.08.1 (build 25.392-b08, mixed mode)`;

const ORACLE = `java version "21.0.2" 2024-01-16 LTS
Java(TM) SE Runtime Environment (build 21.0.2+13-LTS-58)
Java HotSpot(TM) 64-Bit Server VM (build 21.0.2+13-LTS-58, mixed mode, sharing)`;

const UBUNTU = `openjdk version "17.0.13" 2024-10-15
OpenJDK Runtime Environment (build 17.0.13+11-Ubuntu-2ubuntu124.04)
OpenJDK 64-Bit Server VM (build 17.0.13+11-Ubuntu-2ubuntu124.04, mixed mode, sharing)`;

describe('java', () => {
  it('reads the release from java -version, Java 8 included', () => {
    expect(parseJavaVersion(TEMURIN)).toBe('21.0.5');
    expect(parseJavaVersion(CORRETTO_8)).toBe('8.0.392');
    expect(parseJavaVersion(ORACLE)).toBe('21.0.2');
    expect(parseJavaVersion('openjdk version "22-ea" 2024-03-19')).toBe('22');
    expect(parseJavaVersion('The operation couldn’t be completed. Unable to locate a Java Runtime.')).toBeNull();
  });

  it('ignores the options the JVM says it picked up', () => {
    const output = `Picked up JAVA_TOOL_OPTIONS: -Djavax.net.ssl.trustStore=/opt/zulu/cacerts -Dversion="9"
openjdk version "21.0.13.1" 2026-11-17
OpenJDK Runtime Environment (build 21.0.13.1+2-1-24.04.1-Ubuntu)`;
    expect(parseJavaVersion(output)).toBe('21.0.13.1');
    expect(parseJavaDistribution(output)).toBe('openjdk');
  });

  it('reads whose build it is', () => {
    expect(parseJavaDistribution(TEMURIN)).toBe('temurin');
    expect(parseJavaDistribution(CORRETTO_8)).toBe('corretto');
    expect(parseJavaDistribution(ORACLE)).toBe('oracle');
    expect(parseJavaDistribution(UBUNTU)).toBe('openjdk');
  });

  it('is a virtual resource that installs with mise, and with a declared jenv only for OpenJDK', () => {
    const [{ definition }] = describeResources('default', [new JavaResource()]);
    expect(definition).toMatchObject({ type: 'java', virtual: true, providers: ['mise-tool', 'jenv'] });

    const resource = new JavaResource();
    expect(resource.defaultProvider()).toBe('mise-tool');

    const [mise, jenv] = resource.runtimeProviders();
    expect(mise.version!({ version: '21' })).toBe('temurin-21');
    expect(mise.version!({ version: '17', distribution: 'corretto' })).toBe('corretto-17');
    expect(jenv.onlyWhenDeclared).toBe(true);
    expect(jenv.accepts!('21', { version: '21', distribution: 'openjdk' })).toBe(true);
    expect(jenv.accepts!('21', { version: '21' })).toBe(true);
    expect(jenv.accepts!('21', { version: '21', distribution: 'temurin' })).toBe(false);
    expect(jenv.matches!({ version: '21', distribution: 'zulu' })).toBe(false);
  });
});
