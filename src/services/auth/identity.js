/** Parse the shape supplied by POST /user/login (Axios response already unwrapped). */
export function isSuccessfulLoginResponse(response) {
    if (response?.success === false) return false;
    if (response?.success === true) return true;
    const status = String(response?.status ?? '').toLowerCase();
    if (['passed', 'success', 'successful'].includes(status)) return true;
    return Boolean(response?.token || response?.accessToken ||
        response?.data?.token || response?.data?.accessToken);
}

export function userFromLoginResponse(response) {
    const foundUser = response?.data?.foundUser ?? response?.foundUser ??
        response?.data?.user ?? response?.user ?? {};
    const loginId = String(foundUser.loginId ?? '');
    return {
        id: String(foundUser._id ?? foundUser.id ?? ''),
        loginId,
        username: loginId,
        fullname: String(foundUser.fullname ?? foundUser.fullName ?? '').trim(),
        roles: Array.isArray(foundUser.roles) ? foundUser.roles : foundUser.role && foundUser.role !== 'viewer' ? [foundUser.role] : [],
        permissions: Array.isArray(foundUser.permissions) ? foundUser.permissions : [],
        stations: Array.isArray(foundUser.stations) ? foundUser.stations : [],
        operator: !!foundUser.operator,
        // Configurable roles: access is the whole list of a limited account, null for an account with department roles.
        access: Array.isArray(foundUser.access) ? foundUser.access : null,
        extra: Array.isArray(foundUser.extra) ? foundUser.extra : [],
        corrects: Array.isArray(foundUser.corrects) ? foundUser.corrects : null,
        customRoles: Array.isArray(foundUser.customRoles) ? foundUser.customRoles : [],
        duties: Array.isArray(foundUser.duties) ? foundUser.duties : [],
        mustChangePassword: !!foundUser.mustChangePassword,
        requiresTrustedDevice: !!foundUser.requiresTrustedDevice,
        role: String(foundUser.role ?? '').trim().toLowerCase(),
    };
}
