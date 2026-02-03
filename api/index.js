const httpProxy = require('http-proxy');
const { spawn } = require('child_process');

const proxy = httpProxy.createProxyServer({});
let n8nStartPromise;

function startN8nOnce() {
  if (!n8nStartPromise) {
    n8nStartPromise = new Promise((resolve, reject) => {
      const env = {
        ...process.env,
        N8N_PORT: process.env.N8N_PORT || '5678',
        N8N_HOST: process.env.N8N_HOST || '127.0.0.1',
        N8N_PROTOCOL: process.env.N8N_PROTOCOL || 'http',
        N8N_USER_FOLDER: process.env.N8N_USER_FOLDER || '/tmp/n8n',
      };

      const child = spawn(
        process.execPath,
        ['node_modules/n8n/bin/n8n', 'start'],
        { env, stdio: 'pipe' },
      );

      child.on('error', reject);

      let resolved = false;
      const readyTimer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      }, 4000);

      child.stdout.on('data', (chunk) => {
        const text = chunk.toString();
        if (!resolved && text.includes('Editor is now accessible')) {
          resolved = true;
          clearTimeout(readyTimer);
          resolve();
        }
      });

      child.stderr.on('data', () => {
        // Keep process alive; errors will surface via health of proxy.
      });
    });
  }

  return n8nStartPromise;
}

module.exports = async (req, res) => {
  try {
    await startN8nOnce();
    proxy.web(req, res, { target: 'http://127.0.0.1:5678' });
  } catch (err) {
    res.statusCode = 500;
    res.end(`Failed to start n8n: ${err.message || err}`);
  }
};

module.exports.config = {
  api: {
    bodyParser: false,
  },
};
