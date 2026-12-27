import jdk.jshell.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
public class InkLabShell {
    static final PrintStream protocol = System.out;
    static String b64(String text) { return Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8)); }
    static void msg(String kind, String... parts) {
        synchronized(protocol) {
            protocol.print("INKLAB|" + kind);
            for(String part : parts) protocol.print("|" + part);
            protocol.println(); protocol.flush();
        }
    }
    static class Output extends OutputStream {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        int count = 0;
        public synchronized void write(int b) {
            if(count++ < 120000) buffer.write(b);
            if(b == '\n' || buffer.size()>=4096) flush();
        }
        public synchronized void flush() {
            if(buffer.size()>0) {
                msg("OUT",Base64.getEncoder().encodeToString(buffer.toByteArray())); buffer.reset();
            }
        }
        synchronized void reset() { count=0; buffer.reset(); }
    }
    public static void main(String[] args) throws Exception {
        Output output = new Output();
        PrintStream stream = new PrintStream(output,true,StandardCharsets.UTF_8);
        // Full program mode provides interactive stdin; snippets use EOF input.
        try(JShell shell = JShell.builder().in(new ByteArrayInputStream(new byte[0])).out(stream).err(stream).build();
            BufferedReader in = new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8))) {
            if(args.length>0 && !args[0].isEmpty()) shell.addToClasspath(args[0]);
            String line;
            while((line=in.readLine())!=null) {
                output.reset();
                boolean ok=true;
                try {
                    String code=new String(Base64.getDecoder().decode(line),StandardCharsets.UTF_8);
                    while(!code.isBlank()) {
                        SourceCodeAnalysis.CompletionInfo ci=shell.sourceCodeAnalysis().analyzeCompletion(code);
                        if(!ci.completeness().isComplete()) {msg("OUT",b64("Incomplete Java snippet. Check brackets and semicolons.\n"));ok=false;break;}
                        if(ci.source()==null || ci.source().isBlank())break;
                        for(SnippetEvent event : shell.eval(ci.source())) {
                            if(event.status()==Snippet.Status.REJECTED) {
                                ok=false;shell.diagnostics(event.snippet()).forEach(d -> msg("OUT",b64(d.getMessage(Locale.ROOT)+"\n")));
                            }
                            if(event.exception()!=null) {ok=false;msg("OUT",b64(event.exception().toString()+"\n"));}
                            if(event.value()!=null && event.causeSnippet()==null)msg("OUT",b64(event.value()+"\n"));
                        }
                        stream.flush();
                        String next=ci.remaining();
                        if(next==null || next.equals(code))break;
                        code=next;
                    }
                    shell.variables().limit(50).forEach(v -> {
                        try {String value=shell.varValue(v);
                            msg("VAR", b64(v.name()),b64(v.typeName()),b64(value.length()>500 ? value.substring(0,500)+"…" : value));
                        } catch(Exception ignored){}
                    });
                } catch(Exception ex) {ok=false;msg("OUT",b64(ex.toString()+"\n"));}
                stream.flush();msg("DONE",ok?"ok":"error");
            }
        }
    }
}
