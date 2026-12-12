import zlib from 'node:zlib';

/**
 * The files of a new SwiftUI app, described by an XcodeGen project.yml. Everything TestFlight checks is in place: a
 * 1024px app icon without transparency, a generated Info.plist with a launch screen, automatic signing, and the export
 * compliance answer (standard encryption only).
 */

export const IOS_TEMPLATES = ['notes', 'empty'] as const;
export type IosTemplate = typeof IOS_TEMPLATES[number];

export const DEPLOYMENT_TARGET = '17.0';

/** The target and type name for an app name: "My Notes!" -> "MyNotes". Starts with a letter. */
export function targetName(appName: string): string {
  const words = appName.normalize('NFKD').replaceAll(/[^\dA-Za-z ]/g, '').split(/\s+/).filter(Boolean);
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  return /^[A-Za-z]/.test(name) ? name : `App${name}`;
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

export function projectYml({ appName, bundleId, teamId }: { appName: string; bundleId: string; teamId?: string }): string {
  const target = targetName(appName);
  return `# XcodeGen project (https://github.com/yonaskolb/XcodeGen). Edit this and run \`xcodegen generate\` to rebuild
# ${target}.xcodeproj, or just work in Xcode: the generated project is a normal Xcode project.
name: ${target}
options:
  deploymentTarget:
    iOS: "${DEPLOYMENT_TARGET}"
settings:
  base:
    CODE_SIGN_STYLE: Automatic
${teamId ? `    DEVELOPMENT_TEAM: ${teamId}\n` : ''}    MARKETING_VERSION: "1.0"
    CURRENT_PROJECT_VERSION: "1"
    SWIFT_VERSION: "5.0"
targets:
  ${target}:
    type: application
    platform: iOS
    sources: [${target}]
    info:
      path: ${target}/Info.plist
      properties:
        # Only standard HTTPS: TestFlight doesn't ask the export compliance question for each build
        ITSAppUsesNonExemptEncryption: false
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: ${bundleId}
        GENERATE_INFOPLIST_FILE: "YES"
        INFOPLIST_KEY_CFBundleDisplayName: ${yamlString(appName)}
        INFOPLIST_KEY_UIApplicationSceneManifest_Generation: "YES"
        INFOPLIST_KEY_UILaunchScreen_Generation: "YES"
        INFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone: "UIInterfaceOrientationPortrait UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight"
        INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad: "UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight"
        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon
        ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME: AccentColor
        ENABLE_PREVIEWS: "YES"
`;
}

/** A Swift string literal. JSON escapes quotes and backslashes the same way, and app names have no control characters. */
function swiftString(value: string): string {
  return JSON.stringify(value);
}

/** Swift sources of the app, by path relative to the target folder */
export function swiftSources(template: IosTemplate, appName: string): Record<string, string> {
  const target = targetName(appName);
  return template === 'notes' ? notesSources(target, appName) : emptySources(target, appName);
}

function emptySources(target: string, appName: string): Record<string, string> {
  return {
    [`${target}App.swift`]: `import SwiftUI

@main
struct ${target}App: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
`,
    'ContentView.swift': `import SwiftUI

struct ContentView: View {
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "sparkles")
                .font(.system(size: 56))
                .foregroundStyle(.tint)
            Text(${swiftString(`Hello from ${appName}`)})
                .font(.title2.bold())
            Text("Edit ContentView.swift to start building.")
                .foregroundStyle(.secondary)
        }
        .padding()
    }
}

#Preview {
    ContentView()
}
`,
  };
}

function notesSources(target: string, appName: string): Record<string, string> {
  return {
    [`${target}App.swift`]: `import SwiftData
import SwiftUI

@main
struct ${target}App: App {
    var body: some Scene {
        WindowGroup {
            NotesView()
        }
        // Notes are saved on the device with SwiftData
        .modelContainer(for: Note.self)
    }
}
`,
    'Note.swift': `import Foundation
import SwiftData

@Model
final class Note {
    var title: String
    var text: String
    var updatedAt: Date

    init(title: String = "", text: String = "", updatedAt: Date = .now) {
        self.title = title
        self.text = text
        self.updatedAt = updatedAt
    }

    var displayTitle: String {
        title.isEmpty ? "New note" : title
    }
}
`,
    'NotesView.swift': `import SwiftData
import SwiftUI

struct NotesView: View {
    @Environment(\\.modelContext) private var context
    @Query(sort: \\Note.updatedAt, order: .reverse) private var notes: [Note]
    @State private var path: [Note] = []

    var body: some View {
        NavigationStack(path: $path) {
            List {
                ForEach(notes) { note in
                    NavigationLink(value: note) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(note.displayTitle)
                                .font(.headline)
                            Text(note.updatedAt, format: .dateTime.day().month().hour().minute())
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
                .onDelete { offsets in
                    for index in offsets {
                        context.delete(notes[index])
                    }
                }
            }
            .overlay {
                if notes.isEmpty {
                    ContentUnavailableView("No notes yet", systemImage: "note.text", description: Text("Tap the pencil to write your first one."))
                }
            }
            .navigationTitle(${swiftString(appName)})
            .navigationDestination(for: Note.self) { note in
                NoteEditor(note: note)
            }
            .toolbar {
                Button("New note", systemImage: "square.and.pencil") {
                    let note = Note()
                    context.insert(note)
                    path.append(note)
                }
            }
        }
    }
}

#Preview {
    NotesView()
        .modelContainer(for: Note.self, inMemory: true)
}
`,
    'NoteEditor.swift': `import SwiftData
import SwiftUI

struct NoteEditor: View {
    @Bindable var note: Note

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            TextField("Title", text: $note.title)
                .font(.title.bold())
                .padding()
            TextEditor(text: $note.text)
                .padding(.horizontal, 12)
        }
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: note.title) { note.updatedAt = .now }
        .onChange(of: note.text) { note.updatedAt = .now }
    }
}
`,
  };
}

/** Asset catalog files (JSON), by path relative to Assets.xcassets */
export function assetCatalog(tint: Rgb): Record<string, string> {
  const info = { info: { author: 'xcode', version: 1 } };
  const component = (v: number) => (v / 255).toFixed(3);
  return {
    'Contents.json': json(info),
    'AppIcon.appiconset/Contents.json': json({
      images: [{ filename: 'AppIcon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
      ...info,
    }),
    'AccentColor.colorset/Contents.json': json({
      colors: [{ color: { 'color-space': 'srgb', components: { alpha: '1.000', blue: component(tint[2]), green: component(tint[1]), red: component(tint[0]) } }, idiom: 'universal' }],
      ...info,
    }),
  };
}

function json(value: object): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export type Rgb = readonly [number, number, number];

export const TEMPLATE_COLORS: Record<IosTemplate, { from: Rgb; to: Rgb }> = {
  empty: { from: [94, 92, 230], to: [191, 90, 242] },
  notes: { from: [255, 179, 64], to: [255, 120, 50] },
};

/**
 * A 1024x1024 app icon: a diagonal gradient with a white dot in the middle. RGB without an alpha channel, which App
 * Store Connect requires for the App Store icon.
 */
export function appIconPng(from: Rgb, to: Rgb, size = 1024): Buffer {
  const rowLength = 1 + size * 3;
  const pixels = Buffer.alloc(rowLength * size);
  const center = size / 2;
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    pixels[y * rowLength] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const t = (x + y) / (2 * (size - 1));
      // 1 inside the dot, 0 outside, blended over one pixel so the edge isn't jagged
      const coverage = Math.min(1, Math.max(0, radius - Math.hypot(x + 0.5 - center, y + 0.5 - center) + 0.5));
      for (let c = 0; c < 3; c++) {
        const background = from[c] + (to[c] - from[c]) * t;
        pixels[y * rowLength + 1 + x * 3 + c] = Math.round(background + (255 - background) * coverage);
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // color type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xED_B8_83_20 ^ (c >>> 1) : c >>> 1;
  }

  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xFF_FF_FF_FF;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
  }

  return (crc ^ 0xFF_FF_FF_FF) >>> 0;
}

export const GITIGNORE = `# Xcode
xcuserdata/
DerivedData/
*.xcuserstate
# fastlane
build/
fastlane/report.xml
fastlane/test_output/
`;
