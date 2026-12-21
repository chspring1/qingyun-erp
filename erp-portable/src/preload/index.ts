import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('erpApi', {
  call: async (action: string, payload?: any) => {
    const res = await ipcRenderer.invoke('api:call', action, payload)
    if (!res?.ok) throw new Error(res?.error || '调用失败')
    return res.data
  },
})
