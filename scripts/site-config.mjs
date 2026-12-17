// Only public repository identifiers are exposed. No credentials are embedded.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
export function issueRepository(env=process.env){
 const explicit=env.PDFTOOL_ISSUE_REPOSITORY;
 const slug=env.GITHUB_REPOSITORY || (env.VERCEL_GIT_REPO_OWNER&&env.VERCEL_GIT_REPO_SLUG?`${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}`:'');
 const candidate=explicit??(slug?`https://github.com/${slug}`:'');
 return /^https:\/\/github\.com\/[a-z0-9_.-]+\/[a-z0-9_.-]+\/?$/i.test(candidate)?candidate.replace(/\/$/,''):'';
}
export function configureSite(outDir,env=process.env){
 const file=join(outDir,'index.html');const html=readFileSync(file,'utf8');
 const marker=/<meta name="issue-repository" content="[^"]*">/;
 if(!marker.test(html))throw Error('Missing issue repository marker');
 writeFileSync(file,html.replace(marker,`<meta name="issue-repository" content="${issueRepository(env)}">`));
}
