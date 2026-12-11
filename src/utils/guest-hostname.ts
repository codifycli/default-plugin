/** A hostname for a VM's guest OS, from the VM's name: lowercase letters, digits and dashes */
export function guestHostname(name: string): string {
  return name.toLowerCase().replaceAll(/[^a-z\d-]+/g, '-').replaceAll(/^-+|-+$/g, '') || 'vm';
}
