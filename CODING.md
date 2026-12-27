# InkLab coding guide

Open **Developer tools → Runtimes** to check installed interpreters and compilers. For Java choose the JDK root containing both java and javac.

## Coding workflows

### Java Full program
Select Java → Full program. This compiles normal classes with main(), supports Scanner, additional source files and local JARs. Example:
```java
import java.util.Scanner;
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("Enter name: ");
        String name = sc.nextLine();
        System.out.println(name);
    }
}
```
Click Run. Type your name in the live input field, press Enter. If a program expects a whole batch, pre-fill standard input. Invalid `import java.*;` is flagged with a reviewable quick fix.

### Java Notebook / JShell
Select Notebook / JShell. In one cell type `int x = 21;` then run. In another notebook-mode cell type `x * 2` and run; the same session should produce 42. JShell supports snippets/definitions and expression values; use Full program for Scanner input. The session keeps working while InkLab is running. Reset clears session variables. Changing JDK or JARs resets the session.

### Java DSA solution
Select DSA solution mode:
```java
class Solution {
    int sum(int[] nums) {
        int result = 0;
        for (int n : nums) result += n;
        return result;
    }
}
```
Use the method call field `new Solution().sum(new int[]{1,2,3})` and Run, or enter different calls and expected outputs in Test cases. Basic array results are rendered as lists, e.g. [1, 2]. Select Files / JARs to supply ListNode and TreeNode definitions if needed. With helpers enabled use InkLabRunner.list(1,2,3) or InkLabRunner.tree(1,2,3,null,4) in expressions. Returned nodes are formatted as lists. DSA harness expects a non-void Java expression. This is local testing, not an official LeetCode submission or hidden-test judge. Link a question via Practice question and paste its statement for offline use.

### Editor and shortcuts
The inline editor is lightweight. **Pro editor** opens the bundled Monaco editor, with its multi-cursor editing, find/replace, command palette, bracket matches, folding, built-in JS/HTML language support and custom completions. Ctrl+Enter runs code; Shift+Enter runs and adds another code cell. Ctrl+S saves; Alt+Shift+Down duplicates a line. Browser-reserved shortcuts can conflict. The inline editor retains all prior shortcuts. Smart checks for common Java imports/Python syntax use local rules. Monaco member suggestions can query the JDK's javap metadata and optionally Jedi (if installed in the selected Python). Full VS Code extensions, project-wide Java/C++ language servers and general AI completions are not bundled.

### More tools
- **Test cases**: up to eight cases; each runs in a new process. Expected vs actual outputs appear in the code cell. Compare exact output apart from outer whitespace and trailing whitespace on lines.
- **Benchmark** (Code tools): time per case includes build/startup. It is not a proof of Big-O. Complexity estimates are heuristic.
- **Debug / inspect**: Python supports real breakpoints, step-line, continue, variables, recorded line frames and pre-filled input. Set breakpoints by clicking line numbers or entering them in the debugger. Debugging is separate from a persistent Python kernel. Java notebook mode shows variables after a run. DSA Lab remains available for algorithm visualizations; arbitrary Java/C++ execution tracing is not provided.
- **Files / JARs**: add up to 20 Java source files and select existing .jar files for JDBC or other libraries. File names are simple .java names. Entry point is detected or can be set manually. No automatic Maven/Gradle dependency download.
- **Code tools**: save/compare/restore snapshots, explanations and quick fixes, complexity, export source, open a fresh exported folder in VS Code, optional AI. External edits are not synchronized back automatically.
- **PowerShell terminal**: interactive piped local command stream, not a full native terminal/PTY, up to 5 minutes. External terminal-dependent commands may need an actual PowerShell window.
- **Notebook tasks**: add a date, priority and task type in Study planner.
- **Mistake notebook**: save error, code snapshot and your own explanation in the code cell.
- **Revision mode**: hide linked answers/notes/drawings, reveal selectively.
- SQL uses in-memory SQLite, with filterable query results and CSV export; replay earlier cells to reuse tables. HTML/CSS/JS preview runs in a sandboxed iframe.
- Optional AI: existing local Ollama, Gemini or OpenAI providers. No API call until you explicitly request one. Cloud API usage may cost money.
- Existing handwriting, editable drawing, PDF annotation, notes, equations, charts, practice library, search, Save As, history, export, Git/Drive/share features remain available with their prior dependencies and limitations.

