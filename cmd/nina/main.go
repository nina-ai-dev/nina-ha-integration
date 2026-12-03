// nina: Nina at home, with Home Assistant as her backend: the persona (nina-live's app: her voice, her
// core, her rules, her tasks) and acasa's hass behind every far end she reaches (the devices, the house's
// states, the agenda's calendars and lists, the music player, the Echo for the glow, her persona's sensor,
// the radar, the photo albums). Moved here from nina-live (the redesign's step 1, s-b478fe59): the persona
// depends on no deployment.
//
//	nina -config ~/repo/acasa/live/nina.yaml
package main

import (
	"context"
	"flag"
	stdlog "log"
	"os"
	"os/signal"
	"syscall"
	"time"

	semhome "github.com/metis-lang-dev/metis-worlds/libs/semantic-world/go/home"
	_ "github.com/nina-ai-dev/nina-communication-plugin/binding" // her communication plugin: WhatsApp (registers communication)
	_ "github.com/nina-ai-dev/nina-google-plugin/binding"        // her Google Services plugin (registers google-services)
	_ "github.com/nina-ai-dev/nina-ha-plugin/binding"            // her Home Assistant plugin: the home (registers home-assistant)
	"github.com/nina-ai-dev/nina-live/app"
	"gopkg.in/yaml.v3"
)

// Config is nina.yaml: the persona's sections (Home Assistant's hass: among them, the home-assistant plugin's old
// section since 2026-11-29).
type Config struct {
	app.Config `yaml:",inline"`
	// Hass: this home's Home Assistant: via mcp, only through its MCP server (Server: the mcp list's name; the
	// deployment's own wiring, MCPBackends); otherwise the home-assistant plugin's (its settings, else this section:
	// the plugin reads it, registry.Env.Section)
	Hass struct {
		URL    string `yaml:"url"`
		Token  string `yaml:"token"` // its file
		Via    string `yaml:"via"`
		Server string `yaml:"server"`
	} `yaml:"hass"`
}

func now() float64 { return float64(time.Now().UnixNano()) / 1e9 }

func main() {
	cfgPath := flag.String("config", "~/.config/nina/nina.yaml", "nina.yaml")
	flag.Parse()
	var c Config
	b, err := os.ReadFile(app.Expand(*cfgPath))
	if err != nil {
		stdlog.Fatal(err)
	}
	if err := yaml.Unmarshal(b, &c); err != nil {
		stdlog.Fatalf("%s: %v", *cfgPath, err)
	}
	c.Path = *cfgPath // the plugins' old sections (hass:) are read there
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// the home: the home-assistant plugin's (nina-ha-plugin binding/: the map discovered from Home Assistant's
	// registries, then its devices, readings, lists and players), installed from her Plugins card; hass.via mcp, the
	// deployment's own wiring through Home Assistant's MCP server (the map as written: no websocket there)
	var backs app.Backends
	if c.Hass.Via == "mcp" {
		mapPath, err := app.HomeMap(ctx, c.Config, nil)
		if err != nil {
			stdlog.Fatal(err)
		}
		m, err := semhome.LoadMap(mapPath)
		if err != nil {
			stdlog.Fatal(err)
		}
		if backs, err = MCPBackends(ctx, c, m, mapPath); err != nil {
			stdlog.Fatal(err)
		}
	} else if backs, err = app.WithHome(ctx, c.Config, app.Backends{}); err != nil {
		stdlog.Fatal(err)
	}
	if err := app.Run(ctx, c.Config, backs); err != nil {
		stdlog.Fatal(err)
	}
}
