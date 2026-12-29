import ExpoModulesCore
import UIKit

/// No iPhone só o ícone muda. A Apple não deixa trocar o nome, por isso ele é sempre "Nina".
public class DisfarceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Disfarce")

    AsyncFunction("vestir") { (qual: String, promise: Promise) in
      let icone: String? = qual == "nenhum" ? nil : qual
      let app = UIApplication.shared
      guard app.supportsAlternateIcons else { return promise.resolve(false) }
      // O iPhone mostra um aviso a cada troca, então só troca quando precisa.
      guard app.alternateIconName != icone else { return promise.resolve(true) }
      app.setAlternateIconName(icone) { erro in promise.resolve(erro == nil) }
    }.runOnQueue(.main)

    AsyncFunction("vestido") { () -> String in
      UIApplication.shared.alternateIconName ?? "nenhum"
    }.runOnQueue(.main)
  }
}
