const OS = [
  ['os-alma.svg', ['alma']], ['os-alpine.webp', ['alpine']], ['os-centos.svg', ['centos', 'cent os']],
  ['os-debian.svg', ['debian']], ['os-ubuntu.svg', ['ubuntu', 'elementary']], ['os-macos.svg', ['macos', 'mac os', 'darwin', 'os x']],
  ['os-windows.svg', ['windows', 'win32', 'win64', 'microsoft']], ['os-arch.svg', ['arch']], ['os-kail.svg', ['kali', 'kail']],
  ['os-istore.png', ['istore']], ['os-openwrt.svg', ['openwrt', 'open wrt', 'qwrt', 'kwrt', 'immortal']], ['os-nix.svg', ['nixos', 'nix']],
  ['os-rocky.svg', ['rocky']], ['os-fedora.svg', ['fedora']], ['os-openSUSE.svg', ['suse']], ['os-gentoo.svg', ['gentoo']],
  ['os-redhat.svg', ['redhat', 'rhel', 'red hat']], ['os-mint.svg', ['mint']], ['os-manjaro-.svg', ['manjaro']],
  ['os-armbian.png', ['armbian', 'armbox']], ['os-synology.ico', ['synology', 'dsm']], ['os-proxmox.ico', ['proxmox', 'pve']],
  ['os-alibaba.svg', ['alibaba', 'aliyun', 'alinux', 'anolis']], ['os-opencloud.svg', ['opencloud']], ['os-oracle.svg', ['oracle']]
]
export function osIcon(os) {
  const s = String(os || '').toLowerCase()
  for (const [file, keys] of OS) if (keys.some(k => s.includes(k))) return '/os-icons/' + file
  return '/os-icons/os-unknown.svg'
}
