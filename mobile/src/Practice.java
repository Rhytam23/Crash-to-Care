package in.crashtocare.ride;

import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Strictly synthetic payload. USB reverse forwarding or emulator only. */
final class Practice {
    static final String BODY="{\"source\":\"rider\",\"simulated\":true,\"vehicle\":\"two_wheeler\",\"highwayRef\":{\"km\":68},\"speedBeforeKmh\":70,\"peakG\":9,\"conscious\":false}";
    static String submit(boolean emulator) throws IOException { return submit(emulator,-1); }
    static String payload(int kind){
        if(kind<0)return BODY;
        Simulation clip=new Simulation(kind,-1);
        String vehicle=kind==1?"car":"two_wheeler";
        return "{\"source\":\"rider\",\"simulated\":true,\"vehicle\":\""+vehicle+
            "\",\"highwayRef\":{\"km\":68},\"speedBeforeKmh\":"+clip.speed+",\"peakG\":"+clip.peak+
            ",\"conscious\":"+(kind==2?"false":"null")+"}";
    }
    static String submit(boolean emulator,int kind) throws IOException {
        String host=emulator?"10.0.2.2":"127.0.0.1";
        HttpURLConnection c=(HttpURLConnection)new URL("http://"+host+":3000/api/alert").openConnection(Proxy.NO_PROXY);
        try {
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(3500);
            c.setReadTimeout(4500);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type","application/json");
            try (OutputStream out=c.getOutputStream()) { out.write(payload(kind).getBytes(StandardCharsets.UTF_8)); }
            if (c.getResponseCode()!=200 && c.getResponseCode()!=201) throw new IOException("Request declined");
            try (InputStream in=c.getInputStream(); ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                byte[] buf=new byte[2048];
                int n;
                while ((n=in.read(buf))!=-1) {
                    if (out.size()+n>65536) throw new IOException("Response too large");
                    out.write(buf,0,n);
                }
                return out.toString("UTF-8");
            }
        } finally { c.disconnect(); }
    }
}
