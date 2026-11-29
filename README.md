# Workspace Window Groups

<details>
<summary>简体中文 · 工作区窗口组</summary>

把分散在多个 VS Code 窗口里的项目保存为一个组。例如，可以把 Windows 上的前端、WSL 中的后端和 SSH 主机上的配置工程保存为“开发环境”。下次打开这个组，只补开缺少的窗口，不会把它们合并为一个多根工作区。

## 开始使用

需要桌面版 VS Code 1.100.0 或更高版本。扩展 ID：`easyatm.code-window-group-mgr`。界面跟随 VS Code 的显示语言，支持简体中文，其他语言默认显示英文。

1. 在本机安装扩展，打开需要归组的文件夹或 `.code-workspace`。使用 WSL 或 Remote-SSH 时无需在远端再安装此管理器。
2. 打开活动栏的 **工作区窗口组**，点击 **+**。输入组名，取消勾选不需要的工作区，然后点击 **保存组**。取消勾选不会关闭窗口。
3. 在侧栏点选组名，然后点击 **打开组**。已在线的工作区会跳过；其他窗口保持原样。

## 管理组和窗口

- **查看成员**：点击侧栏组名即可查看工作区路径和在线状态。在线成员排在前面，以色条和实心点标出；离线成员排在底部。远程路径会显示对应的 WSL 发行版或 SSH 主机，方便区分同名项目。
- **修改组**：点击铅笔图标或 **修改组**，可以改名、勾选成员，或手动添加文件夹和 `.code-workspace` 文件。列表自动刷新时会保留输入和勾选；取消勾选并保存只会从组中移除成员，不会关闭窗口。
- **打开或关闭成员**：点击 **打开组**，为每个离线成员分别打开一个窗口；也可以用成员右侧的按钮单独打开或关闭。关闭前会显示路径和匹配的窗口数，关闭后成员仍留在组内。
- **关闭组外窗口**：先查看将要关闭的窗口列表，确认后再关闭。组内窗口保持打开；有未保存的修改时，仍由 VS Code 提示处理。
- **删除组**：点击 **删除组** 并确认，只删除组记录，不会关闭窗口或删除项目文件。删除后可以重新使用该组名。

## 常见问题

**为什么有些窗口不在列表中？** 管理器只列出已加载本扩展、共享同一扩展存储目录且能响应的工作区窗口。空窗口和只打开单个文件的窗口不会登记。临时多根工作区需要先另存为 `.code-workspace`。

**为什么改名时提示组名已存在？** 组名忽略首尾空白和大小写。创建或改名不会覆盖另一个组。

**打开组会自动登录 SSH 或配置 WSL 吗？** 不会。打开组使用 VS Code 已有的远程连接配置。请先确认能在 VS Code 中单独打开对应项目；需要认证时，按远程扩展的提示操作。

</details>

<details open>
<summary>English · Workspace Window Groups</summary>

Save projects from separate VS Code windows as a named group. For example, a “Development” group might include a frontend on Windows, a backend in WSL, and a configuration project on an SSH host. Reopening the group opens only the missing workspaces. Each keeps its own window; the projects are not merged into a multi-root workspace.

## Getting started

Requires VS Code Desktop 1.100.0 or later. Extension ID: `easyatm.code-window-group-mgr`. The interface follows VS Code’s display language, with Simplified Chinese support and English as the default.

1. Install the extension locally and open the folders or `.code-workspace` files you want to group. For WSL and Remote-SSH, you do not need to install this manager on the remote side.
2. Select the overlapping-windows icon in the Activity Bar and click **+**. Enter a group name, clear the checkboxes for any workspaces you want to leave out, and click **Save group**. Clearing a checkbox does not close the window.
3. Select the group in the sidebar and click **Open group**. Workspaces that are already open are skipped, and other windows are left alone.

## Managing groups and windows

- **View members:** Select a group in the sidebar to see each workspace’s path and status. Online members appear first, marked with a colored bar and a solid dot. Offline members appear at the bottom. Remote paths include the WSL distribution or SSH host so you can tell projects with the same name apart.
- **Edit a group:** Click the pencil icon or **Edit group** to rename the group, change its members, or add a folder or `.code-workspace` file manually. Automatic status updates preserve your edits and selections. Clearing a checkbox and saving removes the workspace from the group without closing its window.
- **Open or close members:** **Open group** opens each offline member in a separate window. Use the button beside a member to open or close just that workspace. Before closing, the manager shows the path and the number of matching windows. The workspace stays in the group.
- **Close windows outside the group:** Click **Close windows outside the group** to review the list before confirming. Group members stay open, and VS Code handles any prompts for unsaved changes.
- **Delete a group:** Click **Delete group** and confirm. This removes only the group record, without closing windows or deleting project files. You can reuse the name afterward.

## Frequently asked questions

**Why are some windows missing from the list?** A workspace window must have the extension loaded, share the same extension storage directory, and respond to the manager. Empty windows and windows with only a single file are not listed. For an untitled multi-root workspace, save it as a `.code-workspace` file first.

**Why does the manager say the group name already exists?** Group names are compared without regard to capitalization or leading and trailing whitespace. Creating or renaming a group never overwrites another group.

**Does opening a group sign me in to SSH or set up WSL?** No. The manager uses your existing VS Code remote connection settings. First check that you can open the project on its own in VS Code. If authentication is required, follow the prompts from the remote extension.

</details>