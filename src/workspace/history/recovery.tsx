import { useState } from 'react'
import type { HistoryEntry } from '../../core/history'
import { getFrame, type Project } from '../../model'
import type { StudioController } from '../controller'

type Props = {
  controller: StudioController; project: Project; frameId: string
  entry?: HistoryEntry & { snapshotId?: string }
}
type Choice = 'copy' | 'discard' | 'repair'
const actions = { copy: '另存本地副本', discard: '放弃草稿', repair: '修复缺失画布' }

export function Recovery({ controller, project, frameId, entry }: Props) {
  const [choice, setChoice] = useState<Choice>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const doc = controller.current
  if (!doc || doc.project !== project) return null
  const { damage, detached, pending } = doc
  const source = entry?.named && getFrame(entry.after, frameId)
  const canRepair = damage?.frameId === frameId && source && !source.linkedTo && entry?.snapshotId
  const review = (action?: Choice) => { setChoice(action); setError('') }
  async function confirm() {
    if (busy) return
    setBusy(true)
    try {
      if (choice === 'copy') await controller.saveDraftCopy(project)
      if (choice === 'discard') controller.discardDraft(project)
      if (choice === 'repair' && canRepair && damage) await controller.repair(project, frameId, canRepair, damage.baseline)
      review()
    } catch (e) { setChoice(undefined); setError(String(e)) }
    finally { setBusy(false) }
  }
  return <footer>
    {choice ? <>
      <div className="hv-review" role="status">{choice === 'repair' ?
        <>将从「{entry?.label}」补回画布「{getFrame(project, frameId)?.name}」的源码。仅写入 frames/{frameId}/index.html 并更新工程清单，不替换布局和其他文件。请先核对上方 A 的预览或源码。</> :
        choice === 'copy' ? <>将「{project.name}」当前草稿另存为独立本地工程。不会修改原目录，不复制历史记录。</> :
        <>永久放弃「{project.name}」未保存的草稿？此操作无法撤销，不会删除磁盘文件。</>}</div>
      <div className="row"><button className="btn" disabled={busy} onClick={() => review()}>取消</button>
        <button className="btn primary" disabled={busy} onClick={confirm}>确认{actions[choice]}</button></div>
    </> : detached || pending ? <>
      <p role="alert">{detached ? '原目录已断开。草稿仅保留在内存中，关闭窗口或重载会丢失。处理草稿后可重新选择目录授权。' : doc.failed}</p>
      <div className="row"><button className="btn primary" onClick={() => review('copy')}>{actions.copy}</button>
        {detached && <button className="btn" onClick={() => review('discard')}>{actions.discard}</button>}</div>
    </> : <div className="row">
      <strong>工程只读</strong>
      {canRepair ? <button className="btn primary" disabled={doc.repairing} onClick={() => review('repair')}>检查缺页修复</button> :
        <span>{damage?.frameId ? `请选择含缺失画布的命名或交付版本，并选择对比画布「${getFrame(project,damage.frameId)?.name}」。` :
          '仅支持补回唯一缺失的独立画布。请从外部备份恢复损坏或缺失的文件。'}</span>}
    </div>}
    {error && <p role="alert">{error}</p>}
  </footer>
}
