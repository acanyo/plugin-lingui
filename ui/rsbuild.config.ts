import { rsbuildConfig } from '@halo-dev/ui-plugin-bundler-kit/rsbuild'
import { pluginSass } from '@rsbuild/plugin-sass'
import Icons from 'unplugin-icons/rspack'
import type { RsbuildConfig } from '@rsbuild/core'

const PLUGIN_ID = 'plugin-lingui'
const PLUGIN_LAYER = `halo-plugins.${PLUGIN_ID}`
const KEYFRAME_PREFIX = `${PLUGIN_ID}-`
const PROPERTY_PREFIX = `--${PLUGIN_ID}-`

interface PostcssNodeLike {
  type: string
  name?: string
  params?: string
  prop?: string
  value?: string
  selector?: string
  selectors?: string[]
  parent?: PostcssNodeLike
  nodes?: PostcssNodeLike[]
  remove(): void
  append(node: PostcssNodeLike): void
}

interface PostcssRootLike extends PostcssNodeLike {
  nodes: PostcssNodeLike[]
  walkAtRules(callback: (atRule: PostcssNodeLike) => void): void
  walkRules(callback: (rule: PostcssNodeLike) => void): void
  walkDecls(callback: (decl: PostcssNodeLike) => void): void
}

interface PostcssHelpersLike {
  AtRule: new (opts: { name: string; params: string }) => PostcssNodeLike
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function scopeHostSelector(selector: string): string {
  const trimmed = selector.trim()
  if (trimmed === '*') return '.lingui-studio *'
  if (/^(:root|html|body)$/i.test(trimmed)) return '.lingui-studio, .lu-studio-modal'
  return selector
    .replace(/:root\b/g, ':is(.lingui-studio, .lu-studio-modal)')
    .replace(/(^|[\s>+~,(])(html|body)(?=$|[\s>+~,:.)[#])/gi, '$1:is(.lingui-studio, .lu-studio-modal)')
}

function isInsideKeyframes(node: PostcssNodeLike): boolean {
  let parent = node.parent
  while (parent) {
    if (parent.type === 'atrule' && parent.name && /^(-\w+-)?keyframes$/i.test(parent.name)) {
      return true
    }
    parent = parent.parent
  }
  return false
}

const haloPluginLayerPlugin = {
  postcssPlugin: 'halo-plugin-lingui-layer',
  OnceExit(root: PostcssRootLike, { AtRule }: PostcssHelpersLike) {
    const renamedKeyframes = new Map<string, string>()
    const renamedProperties = new Map<string, string>()

    root.walkAtRules((atRule) => {
      if (atRule.name && /^(-\w+-)?keyframes$/i.test(atRule.name) && atRule.params) {
        const name = atRule.params.trim()
        if (name && !name.startsWith(KEYFRAME_PREFIX)) {
          const nextName = `${KEYFRAME_PREFIX}${name}`
          renamedKeyframes.set(name, nextName)
          atRule.params = nextName
        }
      } else if (atRule.name && /^property$/i.test(atRule.name) && atRule.params) {
        const name = atRule.params.trim()
        if (name.startsWith('--') && !name.startsWith(PROPERTY_PREFIX)) {
          const nextName = `${PROPERTY_PREFIX}${name.slice(2)}`
          renamedProperties.set(name, nextName)
          atRule.params = nextName
        }
      }
    })

    if (renamedKeyframes.size > 0 || renamedProperties.size > 0) {
      root.walkDecls((decl) => {
        if (
          renamedKeyframes.size > 0 &&
          decl.prop &&
          decl.value &&
          /^(-\w+-)?animation(-name)?$/i.test(decl.prop)
        ) {
          let nextValue = decl.value
          for (const [oldName, newName] of renamedKeyframes) {
            nextValue = nextValue.replace(
              new RegExp(`(?<![\\w-])${escapeRegExp(oldName)}(?![\\w-])`, 'g'),
              newName,
            )
          }
          decl.value = nextValue
        }
        if (renamedProperties.size > 0) {
          if (decl.prop && renamedProperties.has(decl.prop)) {
            decl.prop = renamedProperties.get(decl.prop)!
          }
          if (decl.value) {
            let nextValue = decl.value
            for (const [oldName, newName] of renamedProperties) {
              nextValue = nextValue.replace(
                new RegExp(`(?<![\\w-])${escapeRegExp(oldName)}(?![\\w-])`, 'g'),
                newName,
              )
            }
            decl.value = nextValue
          }
        }
      })
    }

    root.walkRules((rule) => {
      if (isInsideKeyframes(rule)) return
      if (rule.selectors?.length) {
        rule.selectors = rule.selectors.map(scopeHostSelector)
      }
    })

    root.walkDecls((decl) => {
      if (decl.prop?.startsWith('--ui-')) {
        decl.remove()
      }
    })

    const nodesToWrap: PostcssNodeLike[] = []
    let hasWrappableContent = false
    for (const node of root.nodes) {
      if (node.type === 'atrule') {
        const lowerName = node.name?.toLowerCase()
        if (lowerName === 'charset' || lowerName === 'import' || lowerName === 'namespace') {
          continue
        }
        if (
          lowerName === 'layer' &&
          node.params &&
          (node.params.trim() === PLUGIN_LAYER || node.params.trim().startsWith(`${PLUGIN_LAYER}.`))
        ) {
          continue
        }
      }
      if (node.type !== 'comment') {
        hasWrappableContent = true
      }
      nodesToWrap.push(node)
    }

    if (hasWrappableContent && nodesToWrap.length > 0) {
      const layer = new AtRule({ name: 'layer', params: PLUGIN_LAYER })
      for (const node of nodesToWrap) {
        node.remove()
        layer.append(node)
      }
      root.append(layer)
    }
  },
}

export default rsbuildConfig({
  rsbuild: {
    resolve: { alias: { '@': './src' } },
    plugins: [pluginSass()],
    tools: {
      postcss: {
        postcssOptions: {
          plugins: [haloPluginLayerPlugin],
        },
      },
      rspack: {
        plugins: [Icons({ compiler: 'vue3' })],
        // The prebundled Svelte renderer must retain its own module scope. Re-concatenating it
        // with Vue components can merge minified bindings and skip DOM runtime initialization.
        optimization: { concatenateModules: false },
      },
    },
  },
}) as RsbuildConfig
