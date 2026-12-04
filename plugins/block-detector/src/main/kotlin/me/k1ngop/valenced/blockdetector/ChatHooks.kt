package me.k1ngop.valenced.blockdetector

import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.RelativeLayout
import app.valenced.xposed.api.DexFinder
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import org.json.JSONObject
import java.util.WeakHashMap

private const val MESSAGE_VIEW = "com.discord.chat.presentation.message.MessageView"
private const val MESSAGE = "com.discord.chat.bridge.Message"
private const val CHAT_LIST_VIEW_MANAGER = "com.discord.chat.presentation.list.ChatListViewManager"

private const val CACHE_CAPACITY = 2000
private const val MARGIN_DP = 4f

internal class ChatHooks(dexFinder: DexFinder, private val onError: (Throwable) -> Unit) {
    private val icons = object : LinkedHashMap<String, BlockIcon>(256, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, BlockIcon>) =
            size > CACHE_CAPACITY
    }

    private val strips = WeakHashMap<RelativeLayout, BlockStrip>()
    private var ids: ViewIds? = null

    private val mainHandler = Handler(Looper.getMainLooper())

    private val chatListView: Class<*> = dexFinder.classLoader.loadClass(CHAT_LIST_VIEW_MANAGER).declaredMethods
        .single { it.name == "setFloatingChatInputEnabled" && !it.isBridge }
        .parameterTypes[0]

    private val messageIdField = dexFinder.classLoader.loadClass(MESSAGE).getDeclaredField("id")
        .apply { isAccessible = true }

    private val reported = mutableSetOf<String>()

    private val unhooks: List<XC_MethodHook.Unhook>

    init {
        val setMessage = dexFinder.findMethod {
            matcher {
                declaredClass(MESSAGE_VIEW)
                usingEqStrings("message", "messageContext", "eventHandler")
            }
        } ?: error("MessageView.setMessage not found")

        unhooks = listOf(XposedBridge.hookMethod(setMessage, object : XC_MethodHook() {
            override fun afterHookedMethod(param: MethodHookParam) {
                val view = param.thisObject as RelativeLayout
                val id = messageIdField.get(param.args[0]) as String
                val ids = ids ?: ViewIds(view).also { ids = it }
                if (ids.header == 0 || ids.authorName == 0) {
                    report("Message view has no header or author_name id")
                    return
                }

                val header = view.childWithId(ids.header) as? ViewGroup ?: return
                val author = header.findViewById<View>(ids.authorName) ?: return

                val showsAuthor = author.visibility == View.VISIBLE
                val icon = synchronized(icons) { icons[id] }

                val strip = strips[view]
                    ?: if (showsAuthor && icon != null) insertStrip(view, author, ids.timestamp) ?: return else return
                if (strip.bind(id, showsAuthor, icon)) relayout(view)
            }
        }))
    }

    private class ViewIds(view: View) {
        val header = view.idOf("header")
        val authorName = view.idOf("author_name")
        val timestamp = view.idOf("timestamp")
    }

    fun put(json: String) {
        val obj = JSONObject(json)
        val updates = obj.keys().asSequence().associateWith { key ->
            obj.optJSONArray(key)?.let { BlockIcon(it.getString(0), it.getInt(1)) }
        }

        synchronized(icons) {
            for ((id, icon) in updates) if (icon != null) icons[id] = icon else icons.remove(id)
        }

        mainHandler.post {
            for ((view, strip) in strips) {
                val id = strip.messageId ?: continue
                if (id !in updates) continue
                if (strip.bind(id, strip.showsAuthor, updates[id])) relayout(view)
            }
        }
    }

    fun clear() {
        synchronized(icons) { icons.clear() }
        mainHandler.post {
            for ((view, strip) in strips) if (strip.bind(null, false, null)) relayout(view)
        }
    }

    fun dispose() {
        for (unhook in unhooks) unhook.unhook()
        synchronized(icons) { icons.clear() }
        mainHandler.post {
            for ((view, strip) in strips) {
                strip.detach()
                relayout(view)
            }
            strips.clear()
        }
    }

    private fun report(message: String) {
        if (reported.add(message)) onError(IllegalStateException(message))
    }

    private fun insertStrip(view: RelativeLayout, author: View, timestampId: Int): BlockStrip? {
        val parent = author.parent as? ViewGroup ?: return null
        val strip = BlockStrip(view.context) { report("No drawable resource named \"$it\"") }

        if (parent is LinearLayout && parent.orientation == LinearLayout.HORIZONTAL) {
            val margin = (MARGIN_DP * view.resources.displayMetrics.density).toInt()
            parent.addView(strip, parent.indexOfChild(author) + 1, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply {
                marginStart = margin
                gravity = Gravity.CENTER_VERTICAL
            })
        } else {
            val timestamp = parent.findViewById<View>(timestampId)
            if (timestamp == null) {
                report("The author name is in ${parent.javaClass.name} and there is no timestamp next to it")
                return null
            }
            view.addView(strip, RelativeLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ))
            strip.takePlaceOf(view, timestamp)
        }

        strips[view] = strip
        return strip
    }

    private fun relayout(view: View) {
        val list = generateSequence(view.parent) { it.parent }.firstOrNull(chatListView::isInstance) as View? ?: return
        list.post { list.measureAndLayout() }
    }
}

@Suppress("DiscouragedApi")
private fun View.idOf(name: String) = resources.getIdentifier(name, "id", context.packageName)

private fun ViewGroup.childWithId(id: Int): View? =
    (0 until childCount).asSequence().map(::getChildAt).firstOrNull { it.id == id }

private fun View.measureAndLayout() {
    measure(
        View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY),
    )
    layout(left, top, right, bottom)
}
