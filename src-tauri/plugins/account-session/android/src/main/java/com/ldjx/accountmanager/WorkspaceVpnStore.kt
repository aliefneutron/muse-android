// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
package com.ldjx.accountmanager

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Private keys never cross Tauri IPC, logs, backups, or the account sync store. */
internal object WorkspaceVpnStore {
    private const val ALIAS = "muse.workspace.wireguard.v1"
    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "wireguard.enc"))
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    fun exists(context: Context) = file(context).baseFile.exists()
    @Synchronized fun save(context: Context, bytes: ByteArray, label: String) {
        val plain = JSONObject().put("label", label.take(120)).put("config", bytes.toString(Charsets.UTF_8))
            .toString().toByteArray(Charsets.UTF_8)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        val encrypted = cipher.doFinal(plain)
        val target = file(context)
        val stream = target.startWrite()
        try {
            stream.write(cipher.iv.size)
            stream.write(cipher.iv)
            stream.write(encrypted)
            target.finishWrite(stream)
        } catch (e: Exception) { target.failWrite(stream); throw e }
    }
    @Synchronized fun load(context: Context): Pair<String, ByteArray> {
        val raw = file(context).openRead().use { it.readBytes() }
        val ivSize = raw[0].toInt() and 255
        require(ivSize == 12 && raw.size > ivSize + 17)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply {
            init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, raw.copyOfRange(1, 1 + ivSize)))
        }
        val obj = JSONObject(cipher.doFinal(raw.copyOfRange(1 + ivSize, raw.size)).toString(Charsets.UTF_8))
        return obj.getString("label") to obj.getString("config").toByteArray(Charsets.UTF_8)
    }
}
