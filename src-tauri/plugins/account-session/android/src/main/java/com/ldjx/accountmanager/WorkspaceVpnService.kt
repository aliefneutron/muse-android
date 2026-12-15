// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
package com.ldjx.accountmanager

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class WorkspaceVpnService : Service() {
    companion object {
        const val STOP = "com.ldjx.accountmanager.STOP_WORKSPACE_VPN"
        private const val CHANNEL = "workspace-wireguard"
        private const val ID = 4206
    }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            WorkspaceVpnRuntime.disconnect { stopSelf() }
            return START_NOT_STICKY
        }
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
            NotificationChannel(CHANNEL, "VPN Muse Workspace", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, WorkspaceVpnActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, WorkspaceVpnService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle("WireGuard · Muse Workspace")
            .setContentText("VPN khusus aplikasi ini. Ketuk untuk melihat status.")
            .setContentIntent(open).setOngoing(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Putuskan", stop).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(ID, notification)
        WorkspaceVpnRuntime.connect(applicationContext) { success -> if (!success) stopSelf() }
        return START_NOT_STICKY
    }
    override fun onDestroy() {
        if (WorkspaceVpnRuntime.up || WorkspaceVpnRuntime.busy) WorkspaceVpnRuntime.disconnect {}
        super.onDestroy()
    }
}
