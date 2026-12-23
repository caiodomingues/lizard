// `bun run release`: builds a release of the engine, or checks one by building it again.
//
//   bun run release build --commit <sha> --version <A.B.C> --out <dir>   a dry run of one commit
//   bun run release verify <dir>                                         rebuild from a clean clone
//
// Limits now:
// - Dry runs only: it makes no tag, signs nothing and publishes nothing.

import { buildCommit, Refused, verify } from "./build";

const USAGE = `usage:
  bun run release build --commit <sha> --version <A.B.C> --out <dir>
  bun run release verify <dir>`;

function flags(args: string[]) {
  const named: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      if (i + 1 >= args.length) throw new Refused(`${args[i]} needs a value\n${USAGE}`);
      named[args[i].slice(2)] = args[++i];
    } else rest.push(args[i]);
  }
  return { named, rest };
}

async function main(argv: string[]): Promise<number> {
  const [cmd, ...args] = argv;
  const { named, rest } = flags(args);
  if (cmd === "build") {
    if (rest.length || !named.commit || !named.version || !named.out) throw new Refused(USAGE);
    await buildCommit(named.commit, named.version, named.out);
    return 0;
  }
  if (cmd === "verify" && rest.length === 1) return (await verify(rest[0])) ? 0 : 1;
  throw new Refused(USAGE);
}

try {
  process.exit(await main(process.argv.slice(2)));
} catch (e) {
  if (!(e instanceof Refused)) throw e;
  console.error(e.message);
  process.exit(1);
}
