export type StarterInfo = { id: string; name: string; description: string }

export const starterIds = {
  landing: 'demo-landing',
  mobile: 'demo-mobile',
  admin: 'demo-admin',
} as const

export const starterCatalog: readonly StarterInfo[] = [
  { id: starterIds.landing, name: '企业落地页', description: '产品预约 · shadcn/ui 与 Bootstrap' },
  { id: starterIds.mobile, name: '手机软件（手机参考）', description: '城市夜游 · Vant 与自研 iOS' },
  { id: starterIds.admin, name: '企业中台', description: '订单履约 · Ant Design 与 Element Plus' },
]

export function starterInfo(id: string): StarterInfo | undefined {
  return starterCatalog.find(item => item.id === id)
}
