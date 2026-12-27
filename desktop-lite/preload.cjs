// Copyright 2026 Alief Neutron. Apache-2.0.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workspace', {
  state: () => ipcRenderer.invoke('workspace:state'),
  startSync: address => ipcRenderer.invoke('workspace:sync-start', address),
  stopSync: () => ipcRenderer.invoke('workspace:sync-stop'),
  add: (service, name) => ipcRenderer.invoke('workspace:add', service, name),
  open: id => ipcRenderer.invoke('workspace:open', id),
  portal: id => ipcRenderer.invoke('workspace:portal', id),
  closePortal: () => ipcRenderer.invoke('workspace:close-portal'),
  rename: (id, name) => ipcRenderer.invoke('workspace:rename', id, name),
  remove: id => ipcRenderer.invoke('workspace:remove', id),
  refresh: () => ipcRenderer.invoke('workspace:refresh'),
  saveProxy: (id, enabled, url, clear) => ipcRenderer.invoke('workspace:save-proxy', id, enabled, url, clear),
  pasteProxy: () => ipcRenderer.invoke('workspace:paste-proxy'),
  checkIp: id => ipcRenderer.invoke('workspace:check-ip', id),
  external: target => ipcRenderer.invoke('workspace:external', target),
  bounds: (rect, covered) => ipcRenderer.send('workspace:bounds', rect, covered),
  onState: callback => { ipcRenderer.on('workspace:updated', (_event, state) => callback(state)); },
});
