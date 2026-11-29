# Workspace Window Groups

<details>
<summary>简体中文</summary>

将多个 VS Code 窗口中的工作区（本地、WSL 或 SSH 远程项目）保存为一个组。特别是能**一键将当前所有打开的工作区直接保存为组**，极大简化了多窗口项目的管理。打开组时仅补开未运行的窗口，各窗口独立运行，不合并为多根工作区。

## 功能特性

- **一键保存当前打开的窗口**：自动检测所有已打开的工作区窗口，无需手动逐个添加，直接保存为组。
- **灵活管理组**：支持自由勾选、改名或手动添加其他文件夹和 `.code-workspace`。
- **一键补齐窗口**：打开组时仅补开未运行的成员窗口，跳过已打开的窗口。
- **窗口状态与控制**：实时查看成员在线状态，支持单窗口启闭与一键关闭组外多余窗口。

## 快速上手

1. 像平时一样打开你的各个项目窗口。
2. 打开活动栏的 **工作区窗口组** 视图，点击 **+**，扩展会自动列出当前所有打开的工作区。
3. 输入组名并点击 **保存组**，即可将当前工作状态完整保存。
4. 下次只需在侧栏点击 **打开组**，就能一键恢复所有窗口。

</details>

----

Manage multiple VS Code workspace windows (Local, WSL, or SSH Remote) as named groups. Best of all, **save all currently open workspace windows into a group with a single click**, making multi-window project management effortless. When opening a group, missing windows are opened individually without merging them into a multi-root workspace.

## Features

- **Save open windows instantly**: Automatically detects all currently open workspaces—no need to add them manually one by one.
- **Flexible group management**: Easily select/unselect workspaces, rename groups, or add folders and `.code-workspace` files manually.
- **One-click launch**: Open all offline members in the group at once while skipping already open windows.
- **Window control**: Check real-time member online status, toggle individual workspaces, or close unrelated windows outside the group.

## Quick Start

1. Open your project windows as usual.
2. Open the **Workspace Window Groups** view in the Activity Bar and click **+**—all currently open workspaces are listed automatically.
3. Enter a group name and click **Save group** to snapshot your current workspace layout.
4. Next time, simply select the group in the sidebar and click **Open group** to restore them all.