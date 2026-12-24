package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"
)

const apiPort = "32142"

func verifyPage() {
	if len(system) == 0 || !bytes.Contains(page, []byte("FlyCut")) || !bytes.Contains(page, []byte(`data-gateway="true"`)) {
		log.Fatal("missing browser editor")
	}
}

func probe(host, key string) {
	req, err := http.NewRequest("GET", "http://127.0.0.1:"+apiPort+"/api/models", nil)
	if err != nil {
		log.Fatal(err)
	}
	req.Host = host
	req.Header.Set("X-FlyCut-Internal", key)
	client := &http.Client{Timeout: 3 * time.Second, Transport: &http.Transport{}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		log.Fatal(err)
	}
	defer res.Body.Close()
	var models []publicProfile
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 128<<10)).Decode(&models) != nil || models == nil {
		log.Fatal("gateway readiness failed")
	}
}

func serveContainer(command string) {
	verifyPage()
	if command == "verify" {
		fmt.Println("FlyCut editor OK")
		return
	}
	host := os.Getenv("FLYCUT_GATEWAY_HOST")
	if ip := net.ParseIP(host); ip == nil || ip.To4() == nil || ip.String() != host {
		log.Fatal("invalid gateway host")
	}
	data, err := os.ReadFile(os.Getenv("FLYCUT_GATEWAY_KEY"))
	key := strings.TrimSpace(string(data))
	if err != nil || !regexp.MustCompile("^[a-f0-9]{64}$").MatchString(key) {
		log.Fatal("invalid gateway key")
	}
	if command == "health" {
		probe(host, key)
		return
	}
	if command != "serve" {
		log.Fatal("invalid command")
	}
	config := os.Getenv("FLYCUT_PROFILES")
	if config == "" {
		config = "/data/models.json"
	}
	if _, err = readProfiles(config); err != nil {
		log.Fatal("check models.json")
	}
	g := newGateway("https://"+host, key, config)
	addr := "0.0.0.0:" + apiPort
	if os.Getenv("FLYCUT_LOCAL_TEST") == "1" {
		addr = "127.0.0.1:" + apiPort
	}
	server := http.Server{Addr: addr, Handler: privateHandler(g), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 20 * time.Second, WriteTimeout: 75 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 32768}
	log.Fatal(server.ListenAndServe())
}

func privateHandler(g *gateway) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// The edge authenticates the visitor and overwrites the internal header.
		// Ignore any Authorization header on the private network.
		r.SetBasicAuth("flycut", r.Header.Get("X-FlyCut-Internal"))
		r.Header.Del("X-FlyCut-Internal")
		g.ServeHTTP(w, r)
	})
}
