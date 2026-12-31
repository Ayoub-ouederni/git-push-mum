import subprocess,sys,time
url,cwd=sys.argv[1:3]; t=time.time()
p=subprocess.Popen(['git','push','-o','promis je dors après',url,'main'],cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
for l in iter(p.stdout.readline,b''):
    print(f"{time.time()-t:7.1f}s  {l.decode(errors='replace').rstrip().replace(url,'<adresse>')}",flush=True)
print(f"{time.time()-t:7.1f}s  code de sortie {p.wait()}")
