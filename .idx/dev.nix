{ pkgs, ... }: {
  channel = "stable-23.11";

  packages = [
    pkgs.docker
    pkgs.docker-compose
    pkgs.nodejs_20
    pkgs.python311
    pkgs.postgresql_15
    pkgs.curl
    pkgs.jq
    pkgs.git
  ];

  env = {};

  idx = {
    extensions = [
      "ms-python.python"
      "bradlc.vscode-tailwindcss"
      "dbaeumer.vscode-eslint"
      "esbenp.prettier-vscode"
      "ms-azuretools.vscode-docker"
    ];

    workspace = {
      onCreate = {
        copy-env = "cp .env.example .env";
        pull-images = "docker compose pull || true";
      };
      onStart = {
        start-services = "docker compose up -d 2>&1 | tail -5";
      };
    };

    previews = {
      enable = true;
      previews = {
        frontend = {
          command = ["docker" "compose" "logs" "-f" "frontend"];
          manager = "web";
          port = 5173;
        };
        backend = {
          command = ["docker" "compose" "logs" "-f" "backend"];
          manager = "web";
          port = 8000;
        };
      };
    };
  };
}
