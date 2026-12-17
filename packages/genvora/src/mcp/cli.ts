import { z } from 'zod'
import { runDoctor } from '../cli/doctor.js'
import { listFeatureRows } from '../cli/features.js'
import { scrubSecrets } from '../cli/redact-output.js'
import { readManifest } from '../manifest/index.js'
import { currentEnv } from '../server/config.js'
import { PACKAGE_VERSION } from '../version.js'
import { loadMcpPeer, MCP_INSTALL_HINT, MCP_PEER_MISSING, type McpServerLike } from './peer.js'

/**
 * Diagnostic MCP server. Tools are manifest_lookup, doctor, and feature_lookup.
 * This command does not submit a generation.
 */
export async function mcpCli(options?: { json?: boolean; env?: NodeJS.ProcessEnv }): Promise<number> {
  const env = options?.env ?? currentEnv()
  const peer = loadMcpPeer()
  if (!peer) {
    if (options?.json) {
      process.stdout.write(`${JSON.stringify({ ok: false, code: MCP_PEER_MISSING, hint: MCP_INSTALL_HINT })}\n`)
    } else {
      process.stderr.write(`genvora: ${MCP_PEER_MISSING}\n`)
      process.stderr.write(`${MCP_INSTALL_HINT}\n`)
    }
    return 1
  }
  const server = new peer.server.McpServer(
    { name: 'genvora', version: PACKAGE_VERSION },
    { capabilities: { tools: {} } },
  )
  registerTools(server, env)
  const transport = new peer.stdio.StdioServerTransport()
  if (typeof peer.stdio.serveStdio === 'function') {
    const handle = peer.stdio.serveStdio(() => server, {
      transport,
      onerror: (error) => {
        process.stderr.write(`genvora mcp: ${scrubSecrets(error.message, env)}\n`)
      },
    })
    await waitForClose(transport)
    await handle.close()
    return 0
  }
  if (typeof server.connect === 'function') {
    await server.connect(transport)
    await waitForClose(transport)
    return 0
  }
  process.stderr.write(`genvora: ${MCP_PEER_MISSING}\n`)
  process.stderr.write(`${MCP_INSTALL_HINT}\n`)
  return 1
}

function registerTools(server: McpServerLike, env: NodeJS.ProcessEnv): void {
  server.registerTool(
    'manifest_lookup',
    {
      description: 'Return the GenVora capability manifest. Does not submit a generation.',
      inputSchema: z.object({}),
    },
    async () => textResult(JSON.stringify(readManifest())),
  )
  server.registerTool(
    'doctor',
    {
      description: 'Return the local doctor report. Does not submit a generation and does not print secrets.',
      inputSchema: z.object({}),
    },
    async () => textResult(scrubSecrets(JSON.stringify(await runDoctor(env)), env)),
  )
  server.registerTool(
    'feature_lookup',
    {
      description:
        'Return featureId, providerKind, executionRoute, and costFunction from the registry. costFunction is costInCredits. Does not submit a generation.',
      inputSchema: z.object({ featureId: z.string().optional() }),
    },
    async (args) => {
      const record = args && typeof args === 'object' ? args : {}
      const featureId = typeof record.featureId === 'string' ? record.featureId : undefined
      const rows = listFeatureRows()
      const body = featureId ? rows.find((row) => row.featureId === featureId) ?? { featureId, code: 'UNKNOWN_FEATURE' } : { features: rows }
      return textResult(JSON.stringify(body))
    },
  )
}

function textResult(text: string): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text }] }
}

function waitForClose(transport: { onclose?: () => void }): Promise<void> {
  return new Promise((resolve) => {
    const previous = transport.onclose
    transport.onclose = () => {
      previous?.()
      resolve()
    }
  })
}
