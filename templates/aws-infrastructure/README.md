If you work on infrastructure, you'll want Docker for building and testing containers, Terraform for keeping your cloud setup in code, and the AWS CLI for everything in between. This gets all three onto your machine so you can start working on a project straight away.

When it's done, sign in to AWS with `aws configure sso` (or `aws configure` for access keys) and check it with `aws sts get-caller-identity`.

For kubectl, Helm and an SSH and Git setup as well, look at **Kubernetes SRE Setup**.
