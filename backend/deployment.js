// The team repository is public. Only its main workflow can request a deploy.
// Render keeps the hook private and always checks out its configured branch.
const repository = 'malikadorrer/Animal-Care';
const branch = 'refs/heads/main';
const issuer = 'https://token.actions.githubusercontent.com';
const audience = 'https://animal-care-preview.onrender.com/api/deploy';
const workflow = repository + '/.github/workflows/deploy.yml@' + branch;

module.exports = function configureDeployment(app) {
  const hook = process.env.RENDER_DEPLOY_HOOK;
  if (!hook || !hook.startsWith('https://api.render.com/deploy/')) return;
  const verifier = import('jose').then(({ createRemoteJWKSet, jwtVerify }) => {
    const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
    return token => jwtVerify(token, keys, {
      issuer, audience, algorithms: ['RS256'], maxTokenAge: '5m',
      requiredClaims: ['exp', 'iat', 'repository_id', 'sha', 'workflow_ref']
    });
  });
  let pending;
  app.post('/api/deploy', async (req, res) => {
    const token = req.get('authorization')?.match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!token) return res.sendStatus(401);
    let claims;
    try {
      const verify = await verifier;
      claims = (await verify(token)).payload;
    } catch {
      return res.sendStatus(401);
    }
    if (claims.repository_id !== '1471524269' || claims.repository !== repository ||
        claims.ref !== branch || claims.workflow_ref !== workflow ||
        !['push', 'workflow_dispatch'].includes(claims.event_name) ||
        claims.sha !== req.body?.sha) return res.sendStatus(403);
    if (claims.sha === process.env.RENDER_GIT_COMMIT) return res.sendStatus(204);
    if (pending?.sha === claims.sha && Date.now() - pending.time < 300000) return res.sendStatus(202);
    pending = { sha: claims.sha, time: Date.now() };
    try {
      const response = await fetch(hook, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error('Deployment not accepted');
      return res.sendStatus(202);
    } catch {
      pending = null;
      return res.sendStatus(502);
    }
  });
};
