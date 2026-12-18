'use strict';

const { handleRequest } = require('../server').createApp();

// Vercel may pass either the original URL or the rewrite destination.
module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const endpoint = url.searchParams.get('endpoint');
  if (['/api', '/api/', '/api/index'].includes(url.pathname) && endpoint) {
    url.pathname = '/api/' + endpoint;
    url.searchParams.delete('endpoint');
  }
  if (!url.pathname.startsWith('/api/')) {
    res.writeHead(404);
    return res.end();
  }
  req.url = url.pathname + url.search;
  await handleRequest(req, res);
};
