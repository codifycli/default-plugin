import { z } from '@codifycli/plugin-core';

import { DEFAULT_MYSQL_PORT, MysqlFlavor } from './mysql-family.js';
import { normalizeOptionName } from './mysql-sql.js';

/** Options managed by their own parameter, or that would stop Codify from finding the server */
export const RESERVED_SERVER_OPTIONS = new Set(['port', 'socket', 'datadir', 'basedir', 'user', 'skip_networking']);

/** The schema of mysql and mariadb, which take the same parameters */
export function mysqlFamilySchema(flavor: MysqlFlavor, versionExample: string) {
  return z
    .object({
      version: z
        .string()
        .regex(/^\d+(\.\d+)*$/)
        .optional()
        .describe(`Version to install on macOS, as Homebrew names it (e.g. "${versionExample}" installs ${flavor.id}@${versionExample}). Defaults to Homebrew's ${flavor.id} formula, the newest release. Ignored on Linux, where the version your distribution packages is installed. Codify doesn't move an installed server to another version.`),
      autoStart: z
        .boolean()
        .optional()
        .describe('Run the server in the background and start it with the computer (brew services on macOS, systemd on Linux). Defaults to true. When false, the server isn\'t started on its own: Codify starts it when it changes databases, users or settings.'),
      port: z
        .number()
        .int()
        .min(1)
        .max(65_535)
        .optional()
        .describe(`Port the server listens on. Defaults to ${DEFAULT_MYSQL_PORT}.`),
      rootPassword: z
        .string()
        .min(1)
        .optional()
        .describe(`Password of the root account. Use a secret: \${{ secrets.user.${flavor.id.toUpperCase()}_ROOT_PASSWORD }}. ${flavor.id === 'mysql'
          ? 'On Ubuntu, setting it replaces the socket login of root: use the password with sudo mysql -u root -p.'
          : 'Root can still log in over the socket as the root OS user (sudo mariadb).'}`),
      users: z
        .array(z.object({
          name: z.string().min(1).max(80).describe('User name (e.g. "app").'),
          host: z.string().min(1).optional().describe('Host the user connects from: localhost (the default), % for any host, or an address like 192.168.1.%.'),
          password: z.string().optional().describe('Password of the user. Use a secret.'),
          databases: z
            .array(z.string().min(1))
            .optional()
            .describe('Databases the user gets every privilege on (e.g. ["app_development"]).'),
        }))
        .optional()
        .describe('User accounts to create (e.g. [{ "name": "app", "password": "...", "databases": ["app_development"] }]). Removing one from the list drops it.'),
      databases: z
        .array(z.object({
          name: z.string().min(1).max(64).describe('Name of the database (e.g. "app_development").'),
          charset: z.string().regex(/^\w+$/).optional().describe('Default character set (e.g. "utf8mb4").'),
          collation: z.string().regex(/^\w+$/).optional().describe(`Default collation (e.g. "${flavor.id === 'mysql' ? 'utf8mb4_0900_ai_ci' : 'utf8mb4_unicode_ci'}").`),
        }))
        .optional()
        .describe('Databases to create (e.g. [{ "name": "app_development" }]). Removing one from the list drops it with all its data.'),
      settings: z
        .record(
          z.string().regex(/^[A-Za-z][\w-]*$/).describe('Name of a server option (e.g. "max_connections").'),
          z.union([z.string(), z.number(), z.boolean()]).describe('Value of the option. true and false are written as ON and OFF.'),
        )
        .refine((settings) => !Object.keys(settings).some((key) => RESERVED_SERVER_OPTIONS.has(normalizeOptionName(key))), {
          message: 'Use the port parameter instead of settings.port. socket, datadir, basedir, user and skip_networking can\'t be set by Codify.',
        })
        .optional()
        .describe(`Server options for the [mysqld] section of the option file (e.g. { "max_connections": 500, "sql_mode": "STRICT_TRANS_TABLES" }). Codify writes them to its own option file and restarts the server.`),
    })
    .meta({ $comment: `https://github.com/codifycli/default-plugin/blob/main/src/resources/${flavor.id}/README.md` });
}

export type MysqlFamilyConfig = z.infer<ReturnType<typeof mysqlFamilySchema>>;
export type MysqlUser = NonNullable<MysqlFamilyConfig['users']>[number];
export type MysqlDatabase = NonNullable<MysqlFamilyConfig['databases']>[number];
