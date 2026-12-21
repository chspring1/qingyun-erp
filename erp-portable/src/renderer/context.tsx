import React, { createContext, useContext } from 'react'
import type { AppConfig } from '../shared/config'

export interface AppCtx {
  config: AppConfig
  reloadConfig: () => void
  go: (page: string, params?: any) => void
  params: any
  version: string
  dataDir: string
}

export const Ctx = createContext<AppCtx>({
  config: null as any, reloadConfig: () => {}, go: () => {}, params: {}, version: '', dataDir: '',
})

export const useApp = () => useContext(Ctx)
