const TOKEN_KEY = 'nc.jwt_token';
// The cached Login ID is a display value. The server session identifies the account.
const USER_KEY = 'nc.username';
const USER_DETAILS_KEY = 'nc.user';
const MENU_KEY = 'nc.menuoptionslist';
const REMEMBER_KEY = 'nc.remember_login_id';

function readUser() {
    try {
        const value = JSON.parse(localStorage.getItem(USER_DETAILS_KEY) ?? 'null');
        return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
        return null;
    }
}

export const session = {
    getUsername: () => localStorage.getItem(USER_KEY) ?? '',
    getUser: readUser,
    save(user) {
        localStorage.setItem(USER_KEY, user.loginId);
        localStorage.setItem(USER_DETAILS_KEY, JSON.stringify(user));
    },
    clear() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(USER_DETAILS_KEY);
        localStorage.removeItem(MENU_KEY);
    },
    getRememberedLoginId: () => localStorage.getItem(REMEMBER_KEY) ?? '',
    setRememberedLoginId(loginId) {
        if (loginId) localStorage.setItem(REMEMBER_KEY, loginId);
        else localStorage.removeItem(REMEMBER_KEY);
    },
};
