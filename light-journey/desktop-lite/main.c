#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <strsafe.h>
#include <string.h>

enum { GAME_HTML = 101 };

static BOOL matches_html(const WCHAR *path, const BYTE *html, DWORD length)
{
    HANDLE file = CreateFileW(path, GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL, NULL);
    if (file == INVALID_HANDLE_VALUE) return FALSE;

    LARGE_INTEGER size;
    BOOL matches = FALSE;
    if (GetFileSizeEx(file, &size) && size.QuadPart == (LONGLONG)length) {
        HANDLE mapping = CreateFileMappingW(file, NULL, PAGE_READONLY, 0, 0, NULL);
        if (mapping != NULL) {
            const void *contents = MapViewOfFile(mapping, FILE_MAP_READ, 0, 0, length);
            if (contents != NULL) {
                matches = memcmp(contents, html, length) == 0;
                UnmapViewOfFile(contents);
            }
            CloseHandle(mapping);
        }
    }
    CloseHandle(file);
    return matches;
}

static BOOL prepare_html(const WCHAR *folder, const WCHAR *path, const BYTE *html, DWORD length)
{
    if (matches_html(path, html, length)) return TRUE;

    WCHAR temporary[MAX_PATH];
    if (!GetTempFileNameW(folder, L"LJ", 0, temporary)) return FALSE;
    HANDLE file = CreateFileW(temporary, GENERIC_WRITE, 0, NULL, TRUNCATE_EXISTING,
        FILE_ATTRIBUTE_NORMAL, NULL);
    if (file == INVALID_HANDLE_VALUE) {
        DeleteFileW(temporary);
        return FALSE;
    }
    DWORD written = 0;
    BOOL ready = WriteFile(file, html, length, &written, NULL) && written == length;
    CloseHandle(file);

    if (ready && MoveFileExW(temporary, path, MOVEFILE_REPLACE_EXISTING)) return TRUE;
    DeleteFileW(temporary);
    return ready && matches_html(path, html, length);
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR command, int show)
{
    UNREFERENCED_PARAMETER(previous);
    UNREFERENCED_PARAMETER(show);
    BOOL extract_only = lstrcmpW(command, L"--extract-only") == 0;
    HRSRC resource = FindResourceW(instance, MAKEINTRESOURCEW(GAME_HTML), RT_RCDATA);
    DWORD length = resource == NULL ? 0 : SizeofResource(instance, resource);
    HGLOBAL data = length == 0 ? NULL : LoadResource(instance, resource);
    const BYTE *html = data == NULL ? NULL : LockResource(data);

    WCHAR local[MAX_PATH], folder[MAX_PATH], path[MAX_PATH];
    BOOL ready = html != NULL
        && SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, SHGFP_TYPE_CURRENT, local))
        && SUCCEEDED(StringCchPrintfW(folder, ARRAYSIZE(folder), L"%ls\\Light Journey HTML", local))
        && (CreateDirectoryW(folder, NULL) || GetLastError() == ERROR_ALREADY_EXISTS)
        && SUCCEEDED(StringCchPrintfW(path, ARRAYSIZE(path), L"%ls\\index.html", folder))
        && prepare_html(folder, path, html, length);

    if (ready && extract_only) return 0;
    if (ready && (INT_PTR)ShellExecuteW(NULL, L"open", path, NULL, folder, SW_SHOWNORMAL) > 32) {
        return 0;
    }
    if (!extract_only) {
        MessageBoxW(NULL, ready ? L"无法打开默认浏览器。请在 Windows 中设置 HTML 文件的默认应用。"
            : L"无法准备本地游戏文件。请确认可以写入当前用户的本地应用数据目录。",
            L"光的旅程", MB_OK | MB_ICONERROR);
    }
    return 1;
}
