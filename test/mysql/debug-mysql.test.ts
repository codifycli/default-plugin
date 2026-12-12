import { testSpawn } from '@codifycli/plugin-test';
import { describe, it } from 'vitest';

// Temporary: why runner@localhost (auth_socket) is refused after a restart on the GitHub Linux image
describe('mysql debug', () => {
  it('dumps the auth state around a restart', { timeout: 300_000 }, async () => {
    const root = async (cmd: string) => {
      const r = await testSpawn(cmd, { requiresRoot: true });
      console.log(`\n### root$ ${cmd}\n[${r.status}]\n${r.data}`);
    };
    const user = async (cmd: string) => {
      const r = await testSpawn(cmd);
      console.log(`\n### runner$ ${cmd}\n[${r.status}]\n${r.data}`);
    };
    const sql = 'SELECT user, host, plugin FROM mysql.user; SELECT PLUGIN_NAME, PLUGIN_STATUS, LOAD_OPTION FROM information_schema.PLUGINS WHERE PLUGIN_NAME LIKE \'%socket%\'; SELECT * FROM mysql.plugin;';

    await root('ls -la /etc/mysql /etc/mysql/conf.d /etc/mysql/mysql.conf.d; cat /etc/mysql/my.cnf /etc/mysql/mysql.conf.d/*.cnf /etc/mysql/conf.d/*.cnf 2>&1');
    await root('systemctl cat mysql; systemctl show mysql -p ExecStart -p ExecStartPre');
    await root('systemctl enable --now mysql');
    await root(`mysql -u root -e "${sql}"`);
    await root('mysql -u root -e "INSTALL PLUGIN auth_socket SONAME \'auth_socket.so\';"');
    await root(`mysql -u root -e "CREATE USER IF NOT EXISTS 'runner'@'localhost' IDENTIFIED WITH auth_socket; GRANT ALL PRIVILEGES ON *.* TO 'runner'@'localhost' WITH GRANT OPTION;"`);
    await root(`mysql -u root -e "${sql}"`);
    await user('mysql -e "SELECT CURRENT_USER(), @@version"');
    await root('printf "[mysqld]\\nmax_connections = 150\\n" > /etc/mysql/mysql.conf.d/99-codify.cnf && systemctl restart mysql && sleep 3');
    await root(`mysql -u root -e "${sql}"`);
    await user('mysql -e "SELECT CURRENT_USER(), @@max_connections"');
    await root('tail -50 /var/log/mysql/error.log');
    await root('rm -f /etc/mysql/mysql.conf.d/99-codify.cnf; mysql -u root -e "DROP USER IF EXISTS \'runner\'@\'localhost\'"; systemctl disable --now mysql');
  });
});
