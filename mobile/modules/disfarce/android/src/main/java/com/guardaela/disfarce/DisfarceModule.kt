package com.guardaela.disfarce

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Cada cara do app é um atalho no manifesto (plugins/caras.js). Só um fica ligado por vez. */
class DisfarceModule : Module() {
  private enum class Cara(val chave: String, val nome: String, val icone: Int) {
    NENHUM("nenhum", "GuardaEla", R.mipmap.cara_nenhum),
    DOCES("doces", "Dona Nina", R.mipmap.cara_doces),
    RESTAURANTE("restaurante", "Cantina", R.mipmap.cara_restaurante),
  }

  private val contexto: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  private fun atalho(c: Cara) = ComponentName(contexto.packageName, "${contexto.packageName}.Cara_${c.chave}")

  private fun ligada(c: Cara): Boolean =
    when (contexto.packageManager.getComponentEnabledSetting(atalho(c))) {
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> c == Cara.NENHUM
      else -> false
    }

  private fun liga(c: Cara, sim: Boolean) {
    if (ligada(c) == sim) return
    contexto.packageManager.setComponentEnabledSetting(
      atalho(c),
      if (sim) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
      PackageManager.DONT_KILL_APP,
    )
  }

  /** O nome e o ícone na lista de apps recentes. */
  @Suppress("DEPRECATION")
  private fun recentes(tela: Activity, c: Cara) {
    tela.setTaskDescription(
      if (Build.VERSION.SDK_INT >= 28) ActivityManager.TaskDescription(c.nome, c.icone)
      else ActivityManager.TaskDescription(c.nome),
    )
  }

  private fun atual() = Cara.entries.firstOrNull { ligada(it) } ?: Cara.NENHUM

  // O Android fecha o app se o atalho que o abriu for desligado com ele na tela.
  // Por isso a escolha espera aqui até ela sair do app.
  @Volatile private var espera: Cara? = null

  private fun troca() {
    val nova = espera ?: return
    espera = null
    // Liga a nova antes de desligar a outra: o app nunca fica sem ícone nenhum.
    liga(nova, true)
    Cara.entries.filter { it != nova }.forEach { liga(it, false) }
  }

  private val vigia = object : Application.ActivityLifecycleCallbacks {
    override fun onActivityStarted(a: Activity) = recentes(a, espera ?: atual())
    override fun onActivityStopped(a: Activity) { if (!a.isChangingConfigurations) troca() }
    override fun onActivityCreated(a: Activity, b: Bundle?) = Unit
    override fun onActivityResumed(a: Activity) = Unit
    override fun onActivityPaused(a: Activity) = Unit
    override fun onActivitySaveInstanceState(a: Activity, b: Bundle) = Unit
    override fun onActivityDestroyed(a: Activity) = Unit
  }

  override fun definition() = ModuleDefinition {
    Name("Disfarce")

    OnCreate { (contexto as Application).registerActivityLifecycleCallbacks(vigia) }
    OnDestroy { (contexto as Application).unregisterActivityLifecycleCallbacks(vigia) }

    AsyncFunction("vestir") { chave: String ->
      val nova = Cara.entries.first { it.chave == chave }
      espera = nova.takeIf { it != atual() }
      appContext.currentActivity?.let { tela -> tela.runOnUiThread { recentes(tela, nova) } }
      true
    }

    // Um pedido de ajuda começou: nada de mexer no atalho até ele acabar.
    AsyncFunction("segurar") { -> espera = null }

    AsyncFunction("vestido") { -> atual().chave }
  }
}
