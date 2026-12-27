import { backendUrl } from '@/services/backendUrl';
import { useAuthStore } from '@/stores/authStore';
/**
 * ============================================
 * CARGAR PERMISOS DE UNA SECCIÓN
 * ============================================*/

export async function getSecurityAttributesUser(
    userPk: number,
    categoryPk: number
) {

    const response = await fetch(

        backendUrl(`/WebGetSecurityAttributesUser`),

        {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify({

                userPk,
                categoryPk

            })

        }

    )

    if (!response.ok) {
        throw new Error("Error cargando permisos")
    }

    return await response.json()

}

/** Los cambios de seguridad van con la sesión: el servidor solo los acepta de un administrador o de quien tenga «Seguridad de Usuario». */
async function change(path: string, body: Record<string, unknown>) {
    const response = await fetch(backendUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...useAuthStore().portalRequestConfig().headers },
        body: JSON.stringify(body)
    })
    if (response.ok) return
    const data = await response.json().catch(() => null)
    throw new Error(data?.message || 'No se ha podido guardar el cambio. Vuelve a intentarlo.')
}

export const updatePermissionUser = (userPk: number, attributePk: number, active: boolean, reason?: string) =>
    change('/WebUpdateSecurityPermission', { userPk, attributePk, active, reason })

export const updateModuleUser = (userPk: number, securityPk: number, active: boolean) =>
    change('/WebUpdateSecurityModuleUser', { userPk, securityPk, active })
