import { validateProject } from '../core'
import { normalizeHtml } from '../document'
import { framesOf, type Project } from '../model'
import { adminDemo } from './admin'
import { starterIds, starterInfo } from './catalog'
import { landingDemo } from './landing'
import { mobileDemo } from './mobile'
import { addMobileGuide } from './mobile-guide'
import { useLandingKits } from './landing-builtins'
import { addLandingGuide } from './landing-guide'
import { useAdminKits } from './admin-builtins'
import { addAdminGuide } from './admin-guide'
import { registerKits } from './kit'

import { addLandingArt } from './landing-art'
import { addMobileArt } from './mobile-art'
import { addAdminArt } from './admin-art'

export type Starter = { id: string; create: () => Project }

type Extend = (project: Project) => void

function starter(id: string, factory: () => Project, ...extensions: Extend[]): Starter {
  const info = starterInfo(id)
  if (!info) throw Error(`未知示例工程：${id}`)
  return {
    id: info.id,
    create() {
      const project = structuredClone(factory())
      if (project.id !== info.id) throw Error(`示例工程标识不一致：期望 ${info.id}，实际 ${project.id}`)
      if (project.name !== info.name) throw Error(`示例工程名称不一致：期望 ${info.name}，实际 ${project.name}`)
      for (const extend of extensions) extend(project)
      // Validate the link graph before following it. Only source frames mint IDs;
      // their linked viewports share the normalized HTML, not a second render.
      const result = validateProject(project)
      const frames = framesOf(result)
      const byId = new Map(frames.map(frame => [frame.id, frame]))
      for (const frame of frames) if (!frame.linkedTo) frame.html = normalizeHtml(frame.html)
      for (const frame of frames) {
        if (!frame.linkedTo) continue
        let source = frame
        while (source.linkedTo) source = byId.get(source.linkedTo)!
        frame.html = source.html
      }
      return result
    },
  }
}

export const starterProjects: readonly Starter[] = [
  starter(starterIds.landing, landingDemo, useLandingKits, addLandingGuide, addLandingArt, registerKits),
  starter(starterIds.mobile, mobileDemo, addMobileGuide, addMobileArt, registerKits),
  starter(starterIds.admin, adminDemo, useAdminKits, addAdminGuide, addAdminArt, registerKits),
]
