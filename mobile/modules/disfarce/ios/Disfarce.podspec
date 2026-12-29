Pod::Spec.new do |s|
  s.name           = 'Disfarce'
  s.version        = '1.0.0'
  s.summary        = 'Troca o ícone do app junto com o disfarce'
  s.license        = 'MIT'
  s.author         = 'Lohan Borges'
  s.homepage       = 'https://github.com/LohanLucas10/GuardaEla'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
