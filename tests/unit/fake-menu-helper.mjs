// Stands in for HopperShell --menu: one JSON request per line, one reply per line. The path asked for picks
// how the pretend shell extension behaves.
import { createInterface } from 'node:readline'
import { appendFileSync } from 'node:fs'

const log = process.argv[2]
const note = (s) => log && appendFileSync(log, s + '\n')
const reply = (id, result) => process.stdout.write(JSON.stringify({ id, ok: true, result }) + '\n')
let token = 0

createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, cmd, args } = JSON.parse(line)
  note(`${process.pid} ${cmd}`)
  if (cmd === 'menuOpen') {
    const p = args.paths[0]
    if (p === 'hang') for (;;); // as a stuck extension: nothing in this process answers any more
    if (p === 'crash') process.exit(3)
    token = args.token
    return reply(id, [{ text: '&Open', id: 1, verb: 'open' }, { text: 'Se&nd to', sub: 0 }])
  }
  if (args.token !== token) return process.stdout.write(JSON.stringify({ id, ok: false, error: 'The menu has closed. Open it again.' }) + '\n')
  if (cmd === 'menuSub') return reply(id, [{ text: args.again ? 'later' : 'first', id: 2 }])
  if (cmd === 'menuInvoke') return args.id === 9 ? process.exit(3) : reply(id, `ran ${args.id}${args.sendTo ? ' ' + args.sendTo : ''}`)
  reply(id, true)
}).on('close', () => note(`${process.pid} end`))
