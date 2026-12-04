@file:JvmName("BlockDetector")

package me.k1ngop.valenced.blockdetector

import app.valenced.bridge.asDelegate
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeMethod

@Suppress("UNUSED")
val blockDetector = plugin {
    var hooks: ChatHooks? = null

    start {
        registerNativeMethod("k1ngop.blockdetector.put") { args ->
            val json by args.asDelegate().string()
            hooks?.put(json)
            null
        }

        registerNativeMethod("k1ngop.blockdetector.clear") {
            hooks?.clear()
            null
        }

        try {
            hooks = ChatHooks(dexFinder) { errors.tryEmit(it) }
        } catch (e: Exception) {
            errors.tryEmit(e)
        }
    }

    stop {
        hooks?.dispose()
        hooks = null
    }
}
